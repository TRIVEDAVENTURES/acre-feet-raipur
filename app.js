/* ACRE & FEET – RAIPUR */
const WHATSAPP_NUMBER="918319341274";
const API_BASE_URL="https://acre-feet-raipur-api.onrender.com";
const menu=document.querySelector(".menu-toggle"),nav=document.querySelector(".main-nav");
menu?.addEventListener("click",()=>{const open=nav.classList.toggle("open");menu.setAttribute("aria-expanded",String(open));menu.setAttribute("aria-label",open?"Close menu":"Open menu");});
nav?.querySelectorAll("a").forEach(link=>link.addEventListener("click",()=>{nav.classList.remove("open");menu?.setAttribute("aria-expanded","false");}));
const searchForm=document.getElementById("searchForm");
function applyFilters(){
 const location=document.getElementById("location").value,type=document.getElementById("type").value,size=document.getElementById("size").value;
 const cards=[...document.querySelectorAll(".listing-card")];let matches=0;
 cards.forEach(card=>{const ok=(!location||card.dataset.location===location)&&(!type||card.dataset.type===type)&&(!size||card.dataset.size===size);card.hidden=!ok;if(ok)matches++;});
 document.getElementById("searchFeedback").textContent=matches===cards.length?"Showing all "+matches+" property categories. These are categories, not confirmed live listings.":"Showing "+matches+" matching categories. Availability is confirmed individually by our team.";
 document.getElementById("categoryCount").textContent=matches+" matching categories";
 document.getElementById("listings").scrollIntoView({behavior:"smooth",block:"start"});
}
searchForm?.addEventListener("submit",e=>{e.preventDefault();applyFilters();});
document.getElementById("resetSearch")?.addEventListener("click",()=>{searchForm.reset();document.querySelectorAll(".listing-card").forEach(card=>card.hidden=false);document.getElementById("searchFeedback").textContent="Filters cleared. Browse all property categories.";document.getElementById("categoryCount").textContent="5 property categories";});
document.querySelectorAll(".inquire-btn").forEach(button=>button.addEventListener("click",()=>{
 const key=button.dataset.property.toLowerCase(),field=document.querySelector("#buyerForm [name=requirement]");
 field.value=key.includes("industrial")?"Industrial / commercial land":key.includes("large")?"1 acre+ large land":key.includes("house")?"Resale house / villa":key.includes("flat")?"Resale flat":"Resale plot";
 document.getElementById("buyerFormSection").scrollIntoView({behavior:"smooth"});
}));
function validPhone(v){return /^[6-9]\d{9}$/.test(String(v||"").replace(/\D/g,"").slice(-10));}
async function postForm(form,url,payload,status,success){
 const button=form.querySelector('button[type="submit"]'),phone=form.querySelector('[name="phone"]')?.value;
 if(!validPhone(phone)){status.textContent="कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।";return;}
 button.disabled=true;button.textContent="Submitting…";
 try{const res=await fetch(API_BASE_URL+url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const data=await res.json();if(!res.ok)throw new Error(data.error||"Submission failed");status.textContent=success;form.reset();}
 catch(err){status.textContent="अभी enquiry submit नहीं हो पाई। कृपया थोड़ी देर बाद दोबारा प्रयास करें या WhatsApp करें।";console.error(err);}
 finally{button.disabled=false;button.textContent=form.id==="buyerForm"?"Submit Buyer Requirement ↗":"Submit Property Details ↗";}
}
document.getElementById("buyerForm")?.addEventListener("submit",e=>{
 e.preventDefault();const f=e.currentTarget,d=new FormData(f);
 postForm(f,"/api/enquiries",{name:d.get("name"),phone:d.get("phone"),requirement:["BUYER","Looking for: "+d.get("requirement"),"Location: "+(d.get("location")||"Not specified"),"Budget: "+(d.get("budget")||"Not specified"),"Timeline: "+(d.get("timeline")||"Not specified")].join(" | ")},document.getElementById("buyerStatus"),"धन्यवाद! आपकी enquiry मिल गई है। हमारी टीम आपसे संपर्क करेगी।");
});
document.getElementById("sellerForm")?.addEventListener("submit",e=>{
 e.preventDefault();const f=e.currentTarget,d=new FormData(f);
 postForm(f,"/api/owner-submissions",{name:d.get("name"),phone:d.get("phone"),location:d.get("location"),property_category:d.get("landType"),area_size:d.get("area"),expected_rate:d.get("rate"),map_link:d.get("mapLink"),media_links:d.get("mediaLinks"),property_details:d.get("notes")},document.getElementById("sellerStatus"),"धन्यवाद! आपकी property details review के लिए submit हो गई हैं।");
});
