// Protects private pages. Visitors who are not logged in are sent to login.html.
// It also adds a Log out button to the sidebar.

import { supabase } from "./supabase-client.js";

// Returns the session if the user is logged in, or redirects and returns null.
async function requireLogin() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    window.location.href = "login.html";
    return null;
  }
  return data.session;
}

// Adds a Log out button at the bottom of the sidebar.
function addLogoutButton() {
  const nav = document.querySelector(".sidebar nav");
  if (!nav || document.getElementById("logout-button")) return;

  const button = document.createElement("button");
  button.id = "logout-button";
  button.type = "button";
  button.textContent = "Log out";

  button.addEventListener("click", async () => {
    await supabase.auth.signOut();
    window.location.href = "login.html";
  });

  nav.appendChild(button);
}

// Catches sessions that expire while the page is open.
supabase.auth.onAuthStateChange((event, session) => {
  if (!session) {
    window.location.href = "login.html";
  }
});

requireLogin().then((session) => {
  if (session) {
    addLogoutButton();
  }
});