import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieSession from "cookie-session";
import pg from "pg";
import { timingSafeEqual, createHash, randomBytes, scryptSync } from "node:crypto";

const app = express();
const port = process.env.PORT || 3000;
const required = ["DATABASE_URL","ADMIN_PASSWORD","SESSION_SECRET"];
const missing = required.filter(k => !process.env[k]);
if (missing.length) console.warn("Missing environment variables:", missing.join(", "));
const pool = process.env.DATABASE_URL ? new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes("neon.tech") ? { rejectUnauthorized: false } : undefined,
  max: 5
}) : null;

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.ALLOWED_ORIGIN?.split(",") || false, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieSession({
  name: "af_admin",
  keys: [process.env.SESSION_SECRET || "not-configured"],
  httpOnly: true, secure: true, sameSite: "none",
  maxAge: 8 * 60 * 60 * 1000
}));
const db = (sql, values=[]) => {
  if (!pool) throw new Error("Database is not configured");
  return pool.query(sql, values);
};
const adminOnly = (req,res,next) => req.session?.admin ? next() : res.status(401).json({error:"Admin login required"});
const safeEqual = (a,b) => {
  const x=Buffer.from(String(a)), y=Buffer.from(String(b));
  return x.length===y.length && timingSafeEqual(x,y);
};

app.get("/api/health", async (_req,res) => {
  try { if (!pool) return res.status(503).json({ok:false,database:"not configured"}); await db("SELECT 1"); res.json({ok:true,database:"connected"}); }
  catch { res.status(503).json({ok:false,database:"unavailable"}); }
});
async function readAdminPassword(){
  await db("CREATE TABLE IF NOT EXISTS admin_credentials (id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id=1), password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
  const q=await db("SELECT password_hash,password_salt FROM admin_credentials WHERE id=1");
  return q.rows[0]||null;
}
function verifyStoredPassword(password,record){
  if(!record)return false;
  const actual=scryptSync(String(password),Buffer.from(record.password_salt,"hex"),64);
  const expected=Buffer.from(record.password_hash,"hex");
  return actual.length===expected.length&&timingSafeEqual(actual,expected);
}
app.post("/api/admin/login",async(req,res)=>{
  if (!process.env.SESSION_SECRET) return res.status(503).json({error:"Admin credentials are not configured"});
  try{
    const record=await readAdminPassword(),password=String(req.body?.password||"");
    const valid=record?verifyStoredPassword(password,record):!!process.env.ADMIN_PASSWORD&&safeEqual(password,process.env.ADMIN_PASSWORD);
    if(!valid)return res.status(401).json({error:"Incorrect password"});
    req.session={admin:true};req.sessionOptions.maxAge=req.body?.remember_device===true?30*24*60*60*1000:8*60*60*1000;res.json({ok:true,remembered:req.body?.remember_device===true});
  }catch{return res.status(503).json({error:"Password service unavailable. Please try again."});}
});
app.post("/api/admin/change-password",adminOnly,async(req,res)=>{
  const current=String(req.body?.current_password||""),next=String(req.body?.new_password||"");
  if(next.length<8||next.length>128)return res.status(400).json({error:"New password must be 8–128 characters long"});
  if(next!==String(req.body?.confirm_password||""))return res.status(400).json({error:"New password and confirmation do not match"});
  try{
    const record=await readAdminPassword();
    const valid=record?verifyStoredPassword(current,record):!!process.env.ADMIN_PASSWORD&&safeEqual(current,process.env.ADMIN_PASSWORD);
    if(!valid)return res.status(401).json({error:"Current password is incorrect"});
    if(current===next)return res.status(400).json({error:"New password must be different from current password"});
    const salt=randomBytes(16),hash=scryptSync(next,salt,64);
    await db("INSERT INTO admin_credentials(id,password_hash,password_salt,updated_at) VALUES(1,$1,$2,NOW()) ON CONFLICT(id) DO UPDATE SET password_hash=EXCLUDED.password_hash,password_salt=EXCLUDED.password_salt,updated_at=NOW()",[hash.toString("hex"),salt.toString("hex")]);
    res.json({ok:true,message:"Password changed successfully. Use the new password next time you sign in."});
  }catch{return res.status(503).json({error:"Could not change password. Please try again."});}
});
app.post("/api/admin/logout",(req,res)=>{req.session=null;res.json({ok:true});});
app.get("/api/admin/me",adminOnly,(_req,res)=>res.json({authenticated:true}));
app.post("/api/admin/media-signature",adminOnly,(req,res)=>{const {CLOUDINARY_CLOUD_NAME,CLOUDINARY_API_KEY,CLOUDINARY_API_SECRET}=process.env;if(!CLOUDINARY_CLOUD_NAME||!CLOUDINARY_API_KEY||!CLOUDINARY_API_SECRET)return res.status(503).json({error:"Cloudinary credentials are not configured on the API service."});const resource_type=req.body?.resource_type==="video"?"video":"image";const timestamp=Math.floor(Date.now()/1000),folder="acre-feet/properties";const signature=createHash("sha1").update("folder="+folder+"&timestamp="+timestamp+CLOUDINARY_API_SECRET).digest("hex");res.json({cloud_name:CLOUDINARY_CLOUD_NAME,api_key:CLOUDINARY_API_KEY,timestamp,folder,signature,resource_type});});

app.get("/api/properties",async(req,res)=>{
  try {
    const values=[], where=["status='published'"];
    const add=(column,value)=>{if(value){values.push("%"+String(value).trim()+"%");where.push(column+" ILIKE $"+values.length);}};
    add("location",req.query.location);
    add("property_type",req.query.type);
    if(req.query.q){values.push("%"+String(req.query.q).trim()+"%");const n=values.length;where.push("(title ILIKE $"+n+" OR location ILIKE $"+n+" OR description ILIKE $"+n+")");}
    if(Number.isFinite(Number(req.query.minPrice))&&req.query.minPrice!==""){values.push(Number(req.query.minPrice));where.push("price >= $"+values.length);}
    if(Number.isFinite(Number(req.query.maxPrice))&&req.query.maxPrice!==""){values.push(Number(req.query.maxPrice));where.push("price <= $"+values.length);}
    if(Number.isFinite(Number(req.query.minArea))&&req.query.minArea!==""){values.push(Number(req.query.minArea));where.push("area_value >= $"+values.length);}
    if(Number.isFinite(Number(req.query.maxArea))&&req.query.maxArea!==""){values.push(Number(req.query.maxArea));where.push("area_value <= $"+values.length);}
    if(req.query.areaUnit){values.push(String(req.query.areaUnit));where.push("area_unit = $"+values.length);}
    const sorts={newest:"created_at DESC",price_asc:"price ASC NULLS LAST",price_desc:"price DESC NULLS LAST",area_desc:"area_value DESC NULLS LAST"};
    const order=sorts[req.query.sort]||"featured DESC,created_at DESC";
    const result=await db("SELECT id,title,location,property_type,property_condition,media,land_size,area_value,area_unit,price,price_unit,image_url,video_url,description,featured FROM properties WHERE "+where.join(" AND ")+" ORDER BY "+order+" LIMIT 60",values);
    res.json(result.rows);
  } catch {res.status(503).json({error:"Listings are temporarily unavailable"});}
});
app.get("/api/property-options",async(_req,res)=>{
  try{
    const q=await db("SELECT DISTINCT TRIM(location) AS location,TRIM(property_type) AS property_type FROM properties WHERE status='published' AND COALESCE(TRIM(location),'')<>'' AND COALESCE(TRIM(property_type),'')<>'' ORDER BY TRIM(location),TRIM(property_type)");
    res.json(q.rows);
  }catch{res.status(503).json({error:"Property options are temporarily unavailable"});}
});
app.get("/api/properties/:id",async(req,res)=>{
  try{const q=await db("SELECT id,title,location,property_type,property_condition,media,land_size,area_value,area_unit,price,price_unit,image_url,video_url,description,featured,created_at,updated_at FROM properties WHERE id=$1 AND status='published'",[req.params.id]);if(!q.rowCount)return res.status(404).json({error:"Property not found"});res.json(q.rows[0]);}
  catch{res.status(503).json({error:"Property details are temporarily unavailable"});}
});
app.get("/api/admin/properties",adminOnly,async(_req,res)=>{
  try{res.json((await db("SELECT * FROM properties ORDER BY created_at DESC")).rows);}catch{res.status(503).json({error:"Database unavailable"});}
});
app.post("/api/admin/properties",adminOnly,async(req,res)=>{
  const p=req.body||{};
  if(!p.title||!p.location||!p.property_type) return res.status(400).json({error:"Title, location and property type are required"});
  try{
    const q=await db(`INSERT INTO properties(title,location,property_type,property_condition,media,land_size,area_value,area_unit,price,price_unit,image_url,video_url,description,status,featured)
    VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [p.title,p.location,p.property_type,p.property_condition==="New"?"New":"Resale",JSON.stringify(Array.isArray(p.media)?p.media:[]),p.land_size||"",p.area_value||null,p.area_unit||"sq.ft.",p.price||null,p.price_unit||"total",p.image_url||"",p.video_url||"",p.description||"",p.status||"draft",!!p.featured]);
    res.status(201).json(q.rows[0]);
  }catch{res.status(503).json({error:"Could not save property"});}
});
app.put("/api/admin/properties/:id",adminOnly,async(req,res)=>{
  const p=req.body||{};
  try{
    const q=await db(`UPDATE properties SET title=$1,location=$2,property_type=$3,property_condition=$4,media=$5::jsonb,land_size=$6,area_value=$7,area_unit=$8,price=$9,price_unit=$10,image_url=$11,video_url=$12,description=$13,status=$14,featured=$15,updated_at=NOW() WHERE id=$16 RETURNING *`,
    [p.title,p.location,p.property_type,p.property_condition==="New"?"New":"Resale",JSON.stringify(Array.isArray(p.media)?p.media:[]),p.land_size||"",p.area_value||null,p.area_unit||"sq.ft.",p.price||null,p.price_unit||"total",p.image_url||"",p.video_url||"",p.description||"",p.status||"draft",!!p.featured,req.params.id]);
    if(!q.rowCount)return res.status(404).json({error:"Property not found"});res.json(q.rows[0]);
  }catch{res.status(503).json({error:"Could not update property"});}
});
app.delete("/api/admin/properties/:id",adminOnly,async(req,res)=>{
  try{const q=await db("DELETE FROM properties WHERE id=$1 RETURNING id",[req.params.id]);if(!q.rowCount)return res.status(404).json({error:"Property not found"});res.json({ok:true});}
  catch{res.status(503).json({error:"Could not delete property"});}
});
app.get("/api/admin/enquiries",adminOnly,async(_req,res)=>{
  try{res.json((await db("SELECT e.*,p.title AS property_title FROM enquiries e LEFT JOIN properties p ON p.id=e.property_id ORDER BY e.created_at DESC")).rows);}
  catch{res.status(503).json({error:"Database unavailable"});}
});
async function queueHubLead(payload, externalId){
  try {
    await db("INSERT INTO hub_sync_outbox(external_id,payload) VALUES($1,$2::jsonb) ON CONFLICT(external_id) DO NOTHING",[String(externalId),JSON.stringify(payload)]);
    void flushHubOutbox();
  } catch (err) { console.error("Hub lead queue failed:",err.message); }
}
async function flushHubOutbox(){
  if(!process.env.TRIVEDA_HUB_INGEST_URL || !process.env.TRIVEDA_HUB_INGEST_KEY || !pool) return;
  try {
    const pending=await db("SELECT id,external_id,payload FROM hub_sync_outbox WHERE status='pending' ORDER BY id LIMIT 20");
    for(const item of pending.rows){
      try {
        const response=await fetch(process.env.TRIVEDA_HUB_INGEST_URL,{method:"POST",headers:{"Content-Type":"application/json","X-Integration-Key":process.env.TRIVEDA_HUB_INGEST_KEY},body:JSON.stringify({...item.payload,external_id:item.external_id})});
        const body=await response.json().catch(()=>({}));
        if(response.ok || response.status===409){
          await db("UPDATE hub_sync_outbox SET status='synced',last_error='',synced_at=NOW() WHERE id=$1",[item.id]);
        } else {
          await db("UPDATE hub_sync_outbox SET attempts=attempts+1,last_error=$2 WHERE id=$1",[item.id,String(body.detail||body.error||("HTTP "+response.status)).slice(0,500)]);
        }
      } catch(err) {
        await db("UPDATE hub_sync_outbox SET attempts=attempts+1,last_error=$2 WHERE id=$1",[item.id,String(err.message).slice(0,500)]);
      }
    }
  } catch(err) { console.error("Hub sync worker failed:",err.message); }
}
setInterval(flushHubOutbox,30000).unref?.();

app.post("/api/enquiries",async(req,res)=>{
  const p=req.body||{}, name=String(p.name||"").trim(), phone=String(p.phone||"").replace(/\D/g,"").slice(-10);
  if(!name||!/^[6-9]\d{9}$/.test(phone))return res.status(400).json({error:"A valid name and 10-digit mobile number are required"});
  if(name.length>120||String(p.requirement||"").length>5000)return res.status(400).json({error:"Submitted details are too long"});
  const budget=String(p.budget||"").slice(0,120), preferred_location=String(p.preferred_location||p.location||"").slice(0,200);
  const lead_type=String(p.lead_type||"buyer").slice(0,30), source=String(p.source||"website").slice(0,100), campaign=String(p.campaign||"").slice(0,160);
  const land_size=String(p.land_size||"").slice(0,120), purpose=String(p.purpose||"").slice(0,160), fund_status=String(p.fund_status||"").slice(0,100), timeline=String(p.timeline||"").slice(0,100);
  const score=(fund_status.toLowerCase().includes("ready")?30:0)+(timeline.toLowerCase().includes("immediately")||timeline.toLowerCase().includes("within 1 month")?25:0)+(budget?15:0)+(preferred_location?15:0)+(land_size?10:0)+(purpose?5:0);
  try{
    const q=await db(`INSERT INTO enquiries(name,phone,email,requirement,property_id,budget,preferred_location,lead_type,source,campaign,land_size,purpose,fund_status,timeline,lead_score)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id,lead_score`,
      [name,phone,String(p.email||""),String(p.requirement||""),p.property_id||null,budget,preferred_location,lead_type,source,campaign,land_size,purpose,fund_status,timeline,score]);
    await queueHubLead({name,phone,source,campaign,notes:[p.requirement,budget&&("Budget: "+budget),preferred_location&&("Preferred location: "+preferred_location),land_size&&("Land size: "+land_size),purpose&&("Purpose: "+purpose),timeline&&("Timeline: "+timeline)].filter(Boolean).join(" | "),property_title:""}, "buyer:"+q.rows[0].id);
    res.status(201).json({ok:true,id:q.rows[0].id,lead_score:q.rows[0].lead_score});
  }catch{res.status(503).json({error:"Enquiry could not be saved"});}
});
app.patch("/api/admin/enquiries/:id",adminOnly,async(req,res)=>{
  if(!["new","contacted","closed"].includes(req.body?.status))return res.status(400).json({error:"Invalid status"});
  try{const q=await db("UPDATE enquiries SET status=$1 WHERE id=$2 RETURNING *",[req.body.status,req.params.id]);if(!q.rowCount)return res.status(404).json({error:"Enquiry not found"});res.json(q.rows[0]);}
  catch{res.status(503).json({error:"Could not update enquiry"});}
});

app.use(express.static("."));
app.get("/admin",(req,res)=>res.sendFile(process.cwd()+"/admin.html"));

app.post("/api/owner-submissions",async(req,res)=>{
  const p=req.body||{}, phone=String(p.phone||"").replace(/\D/g,"").slice(-10);
  const requiredFields=["name","location","property_category","area_size","expected_rate"];
  if(requiredFields.some(k=>!String(p[k]||"").trim())||! /^[6-9]\d{9}$/.test(phone)) return res.status(400).json({error:"Please provide all required details and a valid 10-digit mobile number"});
  if(String(p.name).length>120||String(p.location).length>200||String(p.media_links||"").length>4000||String(p.property_details||"").length>5000) return res.status(400).json({error:"Some submitted details are too long"});
  try{
    const q=await db(`INSERT INTO owner_submissions(name,phone,location,property_category,area_size,expected_rate,map_link,media_links,property_details,source,lead_score)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id,lead_score`,
    [String(p.name).trim(),phone,String(p.location).trim(),String(p.property_category).trim(),String(p.area_size).trim(),String(p.expected_rate).trim(),p.map_link||"",p.media_links||"",p.property_details||"",String(p.source||"website").slice(0,100),15+(p.map_link?5:0)+(p.media_links?5:0)]);
    await queueHubLead({name:String(p.name).trim(),phone,source:String(p.source||"website"),campaign:"Owner property submission",notes:["Owner property submission",String(p.property_category),String(p.location),String(p.area_size),String(p.expected_rate),String(p.property_details||"")].join(" | ")}, "owner:"+q.rows[0].id);
    res.status(201).json({ok:true,id:q.rows[0].id,lead_score:q.rows[0].lead_score});
  }catch{res.status(503).json({error:"Property submission could not be saved"});}
});
app.get("/api/admin/owner-submissions",adminOnly,async(_req,res)=>{
  try{res.json((await db("SELECT * FROM owner_submissions ORDER BY created_at DESC")).rows);}
  catch{res.status(503).json({error:"Could not load owner submissions"});}
});
app.patch("/api/admin/owner-submissions/:id",adminOnly,async(req,res)=>{
  const p=req.body||{}, allowed=["pending","reviewing","approved","rejected"];
  if(p.status!==undefined&&!allowed.includes(p.status))return res.status(400).json({error:"Invalid review status"});
  if(p.deal_stage!==undefined&&!["new","contacted","qualified","site_visit","negotiation","booked","lost"].includes(p.deal_stage))return res.status(400).json({error:"Invalid sales stage"});
  if(p.follow_up_at!==undefined&&p.follow_up_at!==null&&p.follow_up_at!==""&&!Number.isFinite(Date.parse(p.follow_up_at)))return res.status(400).json({error:"Invalid follow-up date"});
  const fields={status:"status",admin_notes:"admin_notes",assigned_to:"assigned_to",follow_up_at:"follow_up_at",deal_stage:"deal_stage"};
  const sets=[],values=[];for(const [key,col] of Object.entries(fields)){if(Object.prototype.hasOwnProperty.call(p,key)){values.push(key==="follow_up_at"&&p[key]===""?null:p[key]);sets.push(col+"=$"+values.length);}}
  if(!sets.length)return res.status(400).json({error:"No owner lead fields supplied"});
  try{values.push(req.params.id);const q=await db("UPDATE owner_submissions SET "+sets.join(",")+",updated_at=NOW() WHERE id=$"+values.length+" RETURNING *",values);if(!q.rowCount)return res.status(404).json({error:"Submission not found"});res.json(q.rows[0]);}
  catch{res.status(503).json({error:"Could not update submission"});}
});

// CRM fields are added safely to the existing enquiry records (no lead data is replaced).
async function ensureHubSyncSchema(){
  await db("CREATE TABLE IF NOT EXISTS hub_sync_outbox(id BIGSERIAL PRIMARY KEY,external_id TEXT NOT NULL UNIQUE,payload JSONB NOT NULL,status TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,last_error TEXT NOT NULL DEFAULT '',created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),synced_at TIMESTAMPTZ)");
  await db("CREATE INDEX IF NOT EXISTS hub_sync_pending_idx ON hub_sync_outbox(status,id)");
}
async function ensurePropertyMediaSchema(){await db("ALTER TABLE properties ADD COLUMN IF NOT EXISTS property_condition TEXT NOT NULL DEFAULT 'Resale'");await db("ALTER TABLE properties ADD COLUMN IF NOT EXISTS media JSONB NOT NULL DEFAULT '[]'::jsonb");await db("ALTER TABLE properties ADD COLUMN IF NOT EXISTS video_url TEXT NOT NULL DEFAULT ''");}
async function ensureCrmSchema(){
  await db(`ALTER TABLE enquiries
    ADD COLUMN IF NOT EXISTS assigned_to TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS follow_up_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS site_visit_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS deal_stage TEXT NOT NULL DEFAULT 'new',
    ADD COLUMN IF NOT EXISTS budget TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS preferred_location TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS lead_type TEXT NOT NULL DEFAULT 'buyer',
    ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'website',
    ADD COLUMN IF NOT EXISTS campaign TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS land_size TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS fund_status TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS timeline TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS lead_score INTEGER NOT NULL DEFAULT 0`);
  await db(`ALTER TABLE owner_submissions
    ADD COLUMN IF NOT EXISTS assigned_to TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS follow_up_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS deal_stage TEXT NOT NULL DEFAULT 'new',
    ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'website',
    ADD COLUMN IF NOT EXISTS lead_score INTEGER NOT NULL DEFAULT 0`);
  await db("CREATE INDEX IF NOT EXISTS enquiries_follow_up_idx ON enquiries(follow_up_at)");
  await db("CREATE INDEX IF NOT EXISTS enquiries_site_visit_idx ON enquiries(site_visit_at)");
  await db("CREATE INDEX IF NOT EXISTS owner_submissions_follow_up_idx ON owner_submissions(follow_up_at)");
}
app.get("/api/admin/crm/summary",adminOnly,async(_req,res)=>{
  try{
    const q=await db(`SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE status='new')::int AS new_leads,
      COUNT(*) FILTER (WHERE follow_up_at IS NOT NULL AND follow_up_at::date=CURRENT_DATE AND status<>'closed')::int AS follow_ups_today,
      COUNT(*) FILTER (WHERE follow_up_at<CURRENT_TIMESTAMP AND status<>'closed')::int AS overdue_follow_ups,
      COUNT(*) FILTER (WHERE site_visit_at::date=CURRENT_DATE AND status<>'closed')::int AS visits_today,
      COUNT(*) FILTER (WHERE site_visit_at IS NOT NULL AND site_visit_at>=CURRENT_TIMESTAMP AND status<>'closed')::int AS upcoming_visits,
      COUNT(*) FILTER (WHERE deal_stage='negotiation' AND status<>'closed')::int AS negotiations,
      COUNT(*) FILTER (WHERE deal_stage='booked')::int AS booked
      FROM enquiries`);
    const stages=await db("SELECT deal_stage,COUNT(*)::int AS count FROM enquiries WHERE status<>'closed' GROUP BY deal_stage ORDER BY deal_stage");
    res.json({metrics:q.rows[0],stages:stages.rows});
  }catch{res.status(503).json({error:"CRM dashboard unavailable. Database migration may still be running."});}
});
app.get("/api/admin/crm/tasks",adminOnly,async(_req,res)=>{
  try{
    const q=await db(`SELECT id,name,phone,requirement,status,assigned_to,follow_up_at,site_visit_at,deal_stage,budget,preferred_location,notes,created_at,lead_type,source,campaign,land_size,purpose,fund_status,timeline,lead_score
      FROM enquiries WHERE status<>'closed' ORDER BY
      CASE WHEN follow_up_at<CURRENT_TIMESTAMP THEN 0 WHEN site_visit_at>=CURRENT_TIMESTAMP THEN 1 ELSE 2 END,
      COALESCE(follow_up_at,site_visit_at,created_at) ASC LIMIT 250`);
    res.json(q.rows);
  }catch{res.status(503).json({error:"Could not load CRM tasks"});}
});
app.patch("/api/admin/crm/leads/:id",adminOnly,async(req,res)=>{
  const p=req.body||{};
  const allowedStages=["new","qualified","site_visit","negotiation","booked","lost"];
  if(p.deal_stage!==undefined&&!allowedStages.includes(p.deal_stage))return res.status(400).json({error:"Invalid sales stage"});
  if(p.status!==undefined&&!["new","contacted","closed"].includes(p.status))return res.status(400).json({error:"Invalid lead status"});
  const fields={assigned_to:"assigned_to",follow_up_at:"follow_up_at",site_visit_at:"site_visit_at",deal_stage:"deal_stage",budget:"budget",preferred_location:"preferred_location",notes:"notes",status:"status"};
  const sets=[],values=[];
  for(const [key,col] of Object.entries(fields)){
    if(Object.prototype.hasOwnProperty.call(p,key)){
      const value=(key==="follow_up_at"||key==="site_visit_at")&&p[key]===""?null:p[key];
      values.push(value);sets.push(col+"=$"+values.length);
    }
  }
  if(!sets.length)return res.status(400).json({error:"No CRM fields supplied"});
  if(p.follow_up_at!==undefined&&p.follow_up_at!==null&&p.follow_up_at!==""&&!Number.isFinite(Date.parse(p.follow_up_at)))return res.status(400).json({error:"Invalid follow-up date"});
  if(p.site_visit_at!==undefined&&p.site_visit_at!==null&&p.site_visit_at!==""&&!Number.isFinite(Date.parse(p.site_visit_at)))return res.status(400).json({error:"Invalid site visit date"});
  try{
    values.push(req.params.id);
    const q=await db("UPDATE enquiries SET "+sets.join(",")+" WHERE id=$"+values.length+" RETURNING *",values);
    if(!q.rowCount)return res.status(404).json({error:"Lead not found"});
    res.json(q.rows[0]);
  }catch{res.status(503).json({error:"Could not update lead"});}
});
ensurePropertyMediaSchema().then(()=>ensureCrmSchema()).then(()=>ensureHubSyncSchema()).then(()=>app.listen(port,()=>{console.log("ACRE & FEET API listening on",port);void flushHubOutbox();})).catch(err=>{
  console.error("CRM schema setup failed:",err.message);
  app.listen(port,()=>console.log("ACRE & FEET API listening; CRM schema setup needs attention"));
});
