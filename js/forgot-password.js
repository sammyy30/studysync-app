// Asks Supabase to email a password reset link.

import { supabase } from "./supabase-client.js";

const form = document.getElementById("forgot-form");
const messageBox = document.getElementById("form-message");

function showMessage(text, isError) {
  messageBox.textContent = text;
  messageBox.style.color = isError ? "#b91c1c" : "#15803d";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = document.getElementById("email").value.trim();
  if (!email) {
    showMessage("Please enter your email address.", true);
    return;
  }

  showMessage("Sending the reset link...", false);

  // The link in the email sends the user to reset-password.html.
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: "http://127.0.0.1:5500/reset-password.html",
  });

  if (error) {
    showMessage(error.message, true);
    return;
  }

  // Show the same message whether or not the account exists,
  // so the form can't be used to discover which emails are registered.
  showMessage("If an account exists for that email, a reset link is on its way.", false);
});