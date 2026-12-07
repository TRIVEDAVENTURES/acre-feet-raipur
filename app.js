/* ACRE & FEET – RAIPUR
   Set API_BASE_URL to the deployed Node API origin after backend deployment.
   Keep WHATSAPP_NUMBER blank until the business number is confirmed. */
const WHATSAPP_NUMBER = "";
const API_BASE_URL = ""; // Example: https://acre-feet-api.onrender.com
function wa(message){
  const query=encodeURIComponent(message);
  return WHATSAPP_NUMBER ? "https://wa.me/"+WHATSAPP_NUMBER+"?text="+query : "https://wa.me/?text="+query;
}
const initial="Hello ACRE & FEET – RAIPUR, I would like to discuss a land/property opportunity in Raipur.";
document.querySelectorAll("#contactWhatsApp,#mobileWhatsapp").forEach(link=>link.href=wa(initial));

const menu=document.querySelector(".menu-toggle"),nav=document.querySelector(".nav");
menu?.addEventListener("click",()=>{const open=nav.classList.toggle("open");menu.setAttribute("aria-expanded",String(open));});
nav?.querySelectorAll("a").forEach(link=>link.addEventListener("click",()=>{nav.classList.remove("open");menu?.setAttribute("aria-expanded","false");}));

document.getElementById("searchForm")?.addEventListener("submit",event=>{
  event.preventDefault();
  const location=document.getElementById("location").value,type=document.getElementById("type").value,size=document.getElementById("size").value;
  let matches=0;
  document.querySelectorAll(".listing-card").forEach(card=>{const match=(!location||card.dataset.location===location)&&(!type||card.dataset.type===type)&&(!size||card.dataset.size===size);card.hidden=!match;if(match)matches++;});
  document.getElementById("searchFeedback").textContent=matches?"Showing "+matches+" sample match(es). Submit your requirement and our team can help check availability.":"No sample match for these filters. Submit your requirement and we can understand the brief.";
});
document.querySelectorAll(".inquire-btn").forEach(button=>button.addEventListener("click",()=>{
  document.querySelector("#buyerForm [name=requirement]").value=button.dataset.property.toLowerCase().includes("industrial")?"Industrial land":button.dataset.property.toLowerCase().includes("large")?"1 acre+ land":"Resale plot";
  document.querySelector("#buyerForm [name=location]").value=button.dataset.property.toLowerCase().includes("sejbahar")?"Sejbahar":button.dataset.property.toLowerCase().includes("siltara")?"Siltara":"Old Dhamtari Road";
  document.getElementById("buyer-lead").scrollIntoView({behavior:"smooth"});
}));
async function submitLead(form,statusEl,buildPayload){
  const payload=buildPayload(new FormData(form));
  if(!API_BASE_URL){
    statusEl.textContent="Form design is ready, but secure lead storage is not connected yet. Your details have NOT been saved. Backend connection is the next launch step.";
    return;
  }
  const button=form.querySelector('button[type="submit"]');button.disabled=true;button.textContent="Submitting…";
  try{
    const response=await fetch(API_BASE_URL.replace(/\/$/,"")+"/api/enquiries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to submit enquiry");
    statusEl.textContent="Thank you. Your enquiry has been received. Our team will contact you.";
    form.reset();
  }catch(error){statusEl.textContent="Enquiry could not be saved right now. Please try again later.";console.error(error);}
  finally{button.disabled=false;button.innerHTML=form.id==="buyerForm"?'Submit buyer requirement <span>↗</span>':'Prepare property enquiry <span>↗</span>';}
}
document.getElementById("buyerForm")?.addEventListener("submit",event=>{
  event.preventDefault();
  submitLead(event.currentTarget,document.getElementById("buyerStatus"),data=>({
    name:data.get("name"),phone:data.get("phone"),
    requirement:["BUYER","Looking for: "+data.get("requirement"),"Location: "+data.get("location"),"Budget: "+(data.get("budget")||"Not specified"),"Timeline: "+(data.get("timeline")||"Not specified")].join(" | ")
  }));
});
document.getElementById("sellerForm")?.addEventListener("submit",event=>{
  event.preventDefault();
  const form=event.currentTarget,status=document.getElementById("sellerStatus"),data=new FormData(form);
  if(!API_BASE_URL){status.textContent="Secure submission storage is not connected yet. Your details have NOT been saved.";return;}
  const button=form.querySelector('button[type="submit"]');button.disabled=true;button.textContent="Submitting…";
  try{
    const response=await fetch(API_BASE_URL.replace(/\\/$/,"")+"/api/owner-submissions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      name:data.get("name"),phone:data.get("phone"),location:data.get("location"),property_category:data.get("landType"),
      area_size:data.get("area"),expected_rate:data.get("rate"),map_link:data.get("mapLink"),media_links:data.get("mediaLinks"),property_details:data.get("notes")
    })});
    const result=await response.json();if(!response.ok)throw new Error(result.error||"Submission failed");
    status.textContent="Thank you. Your property details have been submitted for review.";form.reset();
  }catch(error){status.textContent=error.message||"Could not submit right now.";}
  finally{button.disabled=false;button.innerHTML='Submit property for review <span>↗</span>';}

});
