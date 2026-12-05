/* ACRE & FEET – RAIPUR. Configure verified WhatsApp number before launch. */
const WHATSAPP_NUMBER = ""; // India: 91 followed by 10-digit number, digits only
function wa(message){
  const query = encodeURIComponent(message);
  return WHATSAPP_NUMBER
    ? "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + query
    : "https://wa.me/?text=" + query;
}
const initial = "Hello ACRE & FEET – RAIPUR, I would like to discuss a land/property opportunity in Raipur.";
document.querySelectorAll("#contactWhatsApp,#mobileWhatsapp").forEach(link => link.href = wa(initial));

const menu = document.querySelector(".menu-toggle");
const nav = document.querySelector(".nav");
menu?.addEventListener("click", () => {
  const isOpen = nav.classList.toggle("open");
  menu.setAttribute("aria-expanded", String(isOpen));
});
nav?.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
  nav.classList.remove("open");
  menu?.setAttribute("aria-expanded", "false");
}));

document.getElementById("searchForm")?.addEventListener("submit", event => {
  event.preventDefault();
  const location = document.getElementById("location").value;
  const type = document.getElementById("type").value;
  const size = document.getElementById("size").value;
  let matches = 0;
  document.querySelectorAll(".listing-card").forEach(card => {
    const match = (!location || card.dataset.location === location) &&
      (!type || card.dataset.type === type) &&
      (!size || card.dataset.size === size);
    card.hidden = !match;
    if (match) matches++;
  });
  document.getElementById("searchFeedback").textContent = matches
    ? "Showing " + matches + " illustrative match(es). Ask our team to confirm current availability."
    : "No sample match for these filters. Send us your requirement for a tailored search.";
});

document.querySelectorAll(".inquire-btn").forEach(button => {
  button.addEventListener("click", () => {
    const message = "Hello ACRE & FEET – RAIPUR, please share details about: " +
      button.dataset.property + ". Kindly confirm availability and relevant property documents.";
    window.open(wa(message), "_blank", "noopener");
  });
});

document.getElementById("sellerForm")?.addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const message = [
    "Hello ACRE & FEET – RAIPUR, I want to submit a property for review.",
    "Name: " + data.get("name"),
    "Phone: " + data.get("phone"),
    "Location: " + data.get("location"),
    "Land type: " + data.get("landType"),
    "Approx. size: " + (data.get("area") || "Not specified"),
    "Notes: " + (data.get("notes") || "None")
  ].join("\n");
  document.getElementById("sellerStatus").textContent =
    "WhatsApp is opening with your enquiry. Press Send there to share it with the team.";
  window.open(wa(message), "_blank", "noopener");
});