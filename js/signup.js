// Handles the sign-up form: checks the inputs, creates the account,
// and shows a clear message for success or failure.

import { supabase } from "./supabase-client.js";

const form = document.getElementById("signup-form");
const messageBox = document.getElementById("form-message");

// Shows a message in green (success) or red (error).
function showMessage(text, isError) {
  messageBox.textContent = text;
  messageBox.style.color = isError ? "#b91c1c" : "#15803d";
}

form.addEventListener("submit", async (event) => {
  // Stop the browser from reloading the page on submit.
  event.preventDefault();

  const fullName = document.getElementById("full-name").value.trim();
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  // Check the inputs before contacting Supabase.
  if (!fullName || !email || password.length < 8) {
    showMessage("Please fill in every field. The password needs at least 8 characters.", true);
    return;
  }

  showMessage("Creating your account...", false);

  // Supabase Auth creates the user and stores the password securely.
  // full_name is saved with the account, and the trigger copies it into profiles.
  const { data, error } = await supabase.auth.signUp({
    email: email,
    password: password,
    options: {
      data: { full_name: fullName },
    },
  });

  if (error) {
    showMessage(error.message, true);
    return;
  }

  if (data.session) {
    // Email confirmation is off, so the user is logged in right away.
    window.location.href = "dashboard.html";
  } else {
    // Email confirmation is on, so the user must click the link first.
    showMessage("Account created. Check your email to confirm it, then log in.", false);
  }
});