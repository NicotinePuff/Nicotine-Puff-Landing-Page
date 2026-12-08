document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("year").textContent = new Date().getFullYear();

  const overlay = document.getElementById("ageOverlay");
  const ageYes = document.getElementById("ageYes");
  const ageNo = document.getElementById("ageNo");

  // Keep the confirmation for this browser session only.
  if (sessionStorage.getItem("np-age-confirmed") === "yes") {
    overlay.classList.add("hidden");
  }
  ageYes.addEventListener("click", () => {
    sessionStorage.setItem("np-age-confirmed", "yes");
    overlay.classList.add("hidden");
  });
  ageNo.addEventListener("click", () => {
    document.querySelector(".age-card").innerHTML =
      '<div class="eyebrow">ACCESS RESTRICTED</div><h2>Thanks for<br>checking in.</h2><p>You cannot enter this website unless you meet the legal age requirement for your location.</p>';
  });

  const menuButton = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".desktop-nav");
  menuButton.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("open");
    menuButton.setAttribute("aria-expanded", String(isOpen));
  });
  nav.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
    nav.classList.remove("open");
    menuButton.setAttribute("aria-expanded", "false");
  }));
});
