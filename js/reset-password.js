// Lets a user who opened the reset link set a new password.

import { supabase } from "./supabase-client.js";

const form = document.getElementById("reset-form");
const messageBox = document.getElementById("form-message");

function showMessage(text, isError) {
  messageBox.textContent = text;
  messageBox.style.color = isError ? "#b91c1c" : "#15803d";
}

// When the user arrives from the email link, Supabase signs them in
// temporarily. If there is no session, the link was missing or expired.
supabase.auth.getSession().then(({ data }) => {
  if (!data.session) {
    showMessage("This reset link is invalid or has expired. Request a new one.", true);
    form.querySelector("button").disabled = true;
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const password = document.getElementById("password").value;
  const confirmPassword = document.getElementById("confirm-password").value;

  if (password.length < 8) {
    showMessage("The password needs at least 8 characters.", true);
    return;
  }
  if (password !== confirmPassword) {
    showMessage("The two passwords do not match.", true);
    return;
  }

  showMessage("Saving your new password...", false);

  const { error } = await supabase.auth.updateUser({ password: password });

  if (error) {
    showMessage(error.message, true);
    return;
  }

  showMessage("Password updated. Taking you to the log in page...", false);
  // Sign out so the user logs in again with the new password.
  await supabase.auth.signOut();
  setTimeout(() => {
    window.location.href = "login.html";
  }, 1500);
});