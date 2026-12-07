const API="https://acre-feet-raipur-api.onrender.com";
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const menu=$("#menuBtn"),nav=$("#nav");
menu?.addEventListener("click",()=>{const open=nav.classList.toggle("open");menu.setAttribute("aria-expanded",String(open));menu.textContent=open?"✕":"☰";});
$$("nav a").forEach(a=>a.addEventListener("click",()=>nav.classList.remove("open")));
let intent="Buy";
$$(".tab").forEach(t=>t.addEventListener("click",()=>{$$(".tab").forEach(x=>x.classList.remove("active"));t.classList.add("active");intent=t.dataset.intent;if(intent==="Sell"){$("#sell").scrollIntoView({behavior:"smooth"});switchForm("seller");}else if(intent==="Large Land"){$("#propertyType").value="1 Acre+ Large Land";$("#land").scrollIntoView({behavior:"smooth"});}else $("#propertyType").focus();}));
$("#searchForm").addEventListener("submit",e=>{e.preventDefault();const type=$("#propertyType").value||"Any property type",loc=$("#propertyLocation").value||"Raipur and nearby",budget=$("#budget").value||"Flexible budget";$("#buyerForm [name=requirement]").value=type==="Any property type"?"Resale plot":type;$("#buyerForm [name=location]").value=loc;$("#buyerForm [name=budget]").value=budget;$("#requirement").scrollIntoView({behavior:"smooth"});$("#buyerForm [name=name]").focus({preventScroll:true});});
$$(".category-card").forEach(b=>b.addEventListener("click",()=>{$("#buyerForm [name=requirement]").value=b.dataset.category;$("#requirement").scrollIntoView({behavior:"smooth"});}));
$$(".location-list button").forEach(b=>b.addEventListener("click",()=>{$("#buyerForm [name=location]").value=b.dataset.location;$("#requirement").scrollIntoView({behavior:"smooth"});}));
function switchForm(which){const buyer=which==="buyer";$("#buyerForm").hidden=!buyer;$("#sellerForm").hidden=buyer;$$(".form-tab").forEach(t=>t.classList.toggle("active",t.dataset.form===which));}
$$(".form-tab").forEach(t=>t.addEventListener("click",()=>switchForm(t.dataset.form)));
function validPhone(v){return /^[6-9]\d{9}$/.test(String(v||"").replace(/\D/g,"").slice(-10));}
async function send(form,url,payload,status,success){const btn=form.querySelector('button[type="submit"]');const phone=form.querySelector('[name="phone"]')?.value;if(!validPhone(phone)){status.textContent="कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।";return;}btn.disabled=true;btn.textContent="Sending…";try{const res=await fetch(API+url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const data=await res.json();if(!res.ok)throw new Error(data.error||"Submission failed");status.textContent=success;form.reset();}catch(err){status.textContent="अभी enquiry submit नहीं हो पाई। कृपया WhatsApp पर संपर्क करें।";console.error(err);}finally{btn.disabled=false;btn.innerHTML=success.includes("property")?"Submit property details <b>↗</b>":"Send buyer enquiry <b>↗</b>";}}
$("#buyerForm").addEventListener("submit",e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f);send(f,"/api/enquiries",{name:d.get("name"),phone:d.get("phone"),requirement:["BUYER","Looking for: "+d.get("requirement"),"Location: "+(d.get("location")||"Not specified"),"Budget: "+(d.get("budget")||"Not specified"),"Timeline: "+(d.get("timeline")||"Not specified"),"Source: ACRE & FEET Marketplace"].join(" | ")},$("#buyerStatus"),"धन्यवाद! आपकी buyer enquiry मिल गई है। हमारी टीम आपसे संपर्क करेगी।");});
$("#sellerForm").addEventListener("submit",e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f);send(f,"/api/owner-submissions",{name:d.get("name"),phone:d.get("phone"),location:d.get("location"),property_category:d.get("landType"),area_size:d.get("area"),expected_rate:d.get("rate"),map_link:d.get("mapLink"),media_links:d.get("mediaLinks"),property_details:d.get("notes")},$("#sellerStatus"),"धन्यवाद! आपकी property details review के लिए submit हो गई हैं।");});

function escListing(v=""){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function loadPublicListings(filters={}){
 const grid=$("#listingGrid"),count=$("#listingCount");if(!grid)return;
 grid.innerHTML="<p class='listing-empty'>Loading available properties…</p>";
 try{
  const q=new URLSearchParams();if(filters.location)q.set("location",filters.location);if(filters.type)q.set("type",filters.type);
  const res=await fetch(API+"/api/properties?"+q.toString());if(!res.ok)throw Error("Inventory unavailable");
  const rows=await res.json();count.textContent=rows.length+" published listing"+(rows.length===1?"":"s");
  if(!rows.length){grid.innerHTML="<div class='listing-empty'><b>Abhi is category mein published listing nahi hai.</b><span>Apni requirement bhejein — team relevant options share karegi.</span><a href='#requirement'>Share requirement ↗</a></div>";return;}
  grid.innerHTML=rows.map(p=>{
   const img=/^https?:\/\//i.test(p.image_url||"")?p.image_url:"";
   const price=p.price?"₹"+Number(p.price).toLocaleString("en-IN")+(p.price_unit&&p.price_unit!=="total"?" / "+escListing(p.price_unit):""):"Price on request";
   return "<article class='listing-card'>"+(img?"<img src='"+escListing(img)+"' alt='"+escListing(p.title)+"' loading='lazy'>":"<div class='listing-placeholder'>ACRE <span>&</span> FEET</div>")+"<div class='listing-body'><span class='listing-type'>"+escListing(p.property_type)+"</span><h3>"+escListing(p.title)+"</h3><p class='listing-location'>⌖ "+escListing(p.location)+"</p><div class='listing-meta'>"+escListing(p.land_size)+"</div><div class='listing-price'>"+price+"</div><button type='button' data-listing='"+escListing(p.id)+"' data-title='"+escListing(p.title)+"'>Enquire about property ↗</button></div></article>";
  }).join("");
 }catch{count.textContent="Property inventory";grid.innerHTML="<div class='listing-empty'><b>Listings abhi load nahi ho pa rahi hain.</b><span>Direct enquiry ke liye team se sampark karein.</span><a href='#requirement'>Share requirement ↗</a></div>";}
}
$("#searchForm").addEventListener("submit",e=>{e.preventDefault();e.stopImmediatePropagation();const type=$("#propertyType").value,loc=$("#propertyLocation").value,budget=$("#budget").value;$("#buyerForm [name=requirement]").value=type||"Resale plot";$("#buyerForm [name=location]").value=loc||"Raipur and nearby";$("#buyerForm [name=budget]").value=budget||"Flexible budget";loadPublicListings({type,location:loc});$("#listings").scrollIntoView({behavior:"smooth"});},true);
$$(".category-card").forEach(b=>b.addEventListener("click",e=>{e.stopImmediatePropagation();loadPublicListings({type:b.dataset.category});$("#listings").scrollIntoView({behavior:"smooth"});},true));
$("#listingGrid")?.addEventListener("click",e=>{const b=e.target.closest("[data-listing]");if(!b)return;$("#buyerForm [name=requirement]").value=b.dataset.title;$("#buyerForm [name=location]").value="Property ID: "+b.dataset.listing;$("#requirement").scrollIntoView({behavior:"smooth"});});
$("#clearFilters")?.addEventListener("click",()=>{loadPublicListings();$("#propertyType").value="";$("#propertyLocation").value="";$("#budget").value="";});
loadPublicListings();
