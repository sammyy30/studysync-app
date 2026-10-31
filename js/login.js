// Handles the login form: checks the inputs, signs the user in,
// and sends them to the dashboard.

import { supabase } from "./supabase-client.js";

const form = document.getElementById("login-form");
const messageBox = document.getElementById("form-message");

function showMessage(text, isError) {
  messageBox.textContent = text;
  messageBox.style.color = isError ? "#b91c1c" : "#15803d";
}

form.addEventListener("submit", async (event) => {
  // Stop the browser from reloading the page on submit.
  event.preventDefault();

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  if (!email || !password) {
    showMessage("Please enter your email and password.", true);
    return;
  }

  showMessage("Logging in...", false);

  // Supabase checks the password against the stored, encrypted copy.
  const { error } = await supabase.auth.signInWithPassword({
    email: email,
    password: password,
  });

  if (error) {
    showMessage(error.message, true);
    return;
  }

  // Login succeeded. Supabase keeps the session in the browser,
  // so the user stays logged in after a refresh.
  window.location.href = "dashboard.html";
});