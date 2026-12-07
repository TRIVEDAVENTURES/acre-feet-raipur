import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieSession from "cookie-session";
import pg from "pg";
import { timingSafeEqual } from "node:crypto";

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
  httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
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
app.post("/api/admin/login",(req,res)=>{
  if (!process.env.ADMIN_PASSWORD || !process.env.SESSION_SECRET) return res.status(503).json({error:"Admin credentials are not configured"});
  if (!safeEqual(req.body?.password || "",process.env.ADMIN_PASSWORD)) return res.status(401).json({error:"Incorrect password"});
  req.session={admin:true}; res.json({ok:true});
});
app.post("/api/admin/logout",(req,res)=>{req.session=null;res.json({ok:true});});
app.get("/api/admin/me",adminOnly,(_req,res)=>res.json({authenticated:true}));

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
    if(req.query.areaUnit){values.push(String(req.query.areaUnit));where.push("area_unit = $"+values.length);}
    const sorts={newest:"created_at DESC",price_asc:"price ASC NULLS LAST",price_desc:"price DESC NULLS LAST",area_desc:"area_value DESC NULLS LAST"};
    const order=sorts[req.query.sort]||"featured DESC,created_at DESC";
    const result=await db("SELECT id,title,location,property_type,land_size,area_value,area_unit,price,price_unit,image_url,description,featured FROM properties WHERE "+where.join(" AND ")+" ORDER BY "+order+" LIMIT 60",values);
    res.json(result.rows);
  } catch {res.status(503).json({error:"Listings are temporarily unavailable"});}
});
app.get("/api/properties/:id",async(req,res)=>{
  try{const q=await db("SELECT id,title,location,property_type,land_size,area_value,area_unit,price,price_unit,image_url,description,featured FROM properties WHERE id=$1 AND status='published'",[req.params.id]);if(!q.rowCount)return res.status(404).json({error:"Property not found"});res.json(q.rows[0]);}
  catch{res.status(503).json({error:"Property details are temporarily unavailable"});}
});
app.get("/api/admin/properties",adminOnly,async(_req,res)=>{
  try{res.json((await db("SELECT * FROM properties ORDER BY created_at DESC")).rows);}catch{res.status(503).json({error:"Database unavailable"});}
});
app.post("/api/admin/properties",adminOnly,async(req,res)=>{
  const p=req.body||{};
  if(!p.title||!p.location||!p.property_type||!p.land_size) return res.status(400).json({error:"Title, location, type and land size are required"});
  try{
    const q=await db(`INSERT INTO properties(title,location,property_type,land_size,area_value,area_unit,price,price_unit,image_url,description,status,featured)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [p.title,p.location,p.property_type,p.land_size,p.area_value||null,p.area_unit||"sq.ft.",p.price||null,p.price_unit||"total",p.image_url||"",p.description||"",p.status||"draft",!!p.featured]);
    res.status(201).json(q.rows[0]);
  }catch{res.status(503).json({error:"Could not save property"});}
});
app.put("/api/admin/properties/:id",adminOnly,async(req,res)=>{
  const p=req.body||{};
  try{
    const q=await db(`UPDATE properties SET title=$1,location=$2,property_type=$3,land_size=$4,area_value=$5,area_unit=$6,price=$7,price_unit=$8,image_url=$9,description=$10,status=$11,featured=$12,updated_at=NOW() WHERE id=$13 RETURNING *`,
    [p.title,p.location,p.property_type,p.land_size,p.area_value||null,p.area_unit||"sq.ft.",p.price||null,p.price_unit||"total",p.image_url||"",p.description||"",p.status||"draft",!!p.featured,req.params.id]);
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
app.post("/api/enquiries",async(req,res)=>{
  const {name,phone,email="",requirement="",property_id=null}=req.body||{};
  if(!name||!phone)return res.status(400).json({error:"Name and phone are required"});
  try{const q=await db("INSERT INTO enquiries(name,phone,email,requirement,property_id) VALUES($1,$2,$3,$4,$5) RETURNING id",[name,phone,email,requirement,property_id]);res.status(201).json({ok:true,id:q.rows[0].id});}
  catch{res.status(503).json({error:"Enquiry could not be saved"});}
});
app.patch("/api/admin/enquiries/:id",adminOnly,async(req,res)=>{
  if(!["new","contacted","closed"].includes(req.body?.status))return res.status(400).json({error:"Invalid status"});
  try{const q=await db("UPDATE enquiries SET status=$1 WHERE id=$2 RETURNING *",[req.body.status,req.params.id]);if(!q.rowCount)return res.status(404).json({error:"Enquiry not found"});res.json(q.rows[0]);}
  catch{res.status(503).json({error:"Could not update enquiry"});}
});

app.use(express.static("."));
app.get("/admin",(req,res)=>res.sendFile(process.cwd()+"/admin.html"));

app.post("/api/owner-submissions",async(req,res)=>{
  const p=req.body||{};
  const requiredFields=["name","phone","location","property_category","area_size","expected_rate"];
  if(requiredFields.some(k=>!String(p[k]||"").trim())) return res.status(400).json({error:"Please complete all required property details"});
  if(String(p.name).length>120||String(p.phone).length>30||String(p.location).length>200||String(p.media_links||"").length>4000||String(p.property_details||"").length>5000) return res.status(400).json({error:"Some submitted details are too long"});
  try{
    const q=await db(`INSERT INTO owner_submissions(name,phone,location,property_category,area_size,expected_rate,map_link,media_links,property_details)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [p.name.trim(),p.phone.trim(),p.location.trim(),p.property_category.trim(),p.area_size.trim(),p.expected_rate.trim(),p.map_link||"",p.media_links||"",p.property_details||""]);
    res.status(201).json({ok:true,id:q.rows[0].id});
  }catch{res.status(503).json({error:"Property submission could not be saved"});}
});
app.get("/api/admin/owner-submissions",adminOnly,async(_req,res)=>{
  try{res.json((await db("SELECT * FROM owner_submissions ORDER BY created_at DESC")).rows);}
  catch{res.status(503).json({error:"Could not load owner submissions"});}
});
app.patch("/api/admin/owner-submissions/:id",adminOnly,async(req,res)=>{
  const {status,admin_notes=""}=req.body||{};
  if(!["pending","reviewing","approved","rejected"].includes(status)) return res.status(400).json({error:"Invalid review status"});
  try{const q=await db("UPDATE owner_submissions SET status=$1,admin_notes=$2,updated_at=NOW() WHERE id=$3 RETURNING *",[status,String(admin_notes).slice(0,3000),req.params.id]);if(!q.rowCount)return res.status(404).json({error:"Submission not found"});res.json(q.rows[0]);}
  catch{res.status(503).json({error:"Could not update submission"});}
});

app.listen(port,()=>console.log("ACRE & FEET API listening on",port));
