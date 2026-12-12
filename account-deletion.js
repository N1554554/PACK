(() => {
  "use strict";
  const confirmation = "DELETE MY PACK ACCOUNT";
  window.packAccountDeletion = {
    mount(container, { db, isBusy, onDeleted }) {
      if (!container || !db || typeof onDeleted !== "function" || container.querySelector("[data-pack-delete-account]")) return;
      const details = document.createElement("details");
      details.dataset.packDeleteAccount = "";
      details.className = "panel";
      details.innerHTML = '<summary>Delete account</summary>' +
        '<p>This permanently deletes your PACK account, progress, Fates and Gems. You cannot undo this. Limited payment records may be retained without your PACK account ID.</p>' +
        '<form autocomplete="off"><label>Current password <input type="password" name="password" autocomplete="current-password" required maxlength="1024"></label>' +
        '<label>Type DELETE MY PACK ACCOUNT <input name="confirmation" autocomplete="off" spellcheck="false" required maxlength="25"></label>' +
        '<button type="submit" class="full">Permanently delete account</button><p role="status" aria-live="polite"></p></form>';
      const form = details.querySelector("form");
      const password = form.elements.namedItem("password");
      const typed = form.elements.namedItem("confirmation");
      const submit = form.querySelector("button");
      const status = form.querySelector("[role=status]");
      let pending = false;
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (pending) return;
        if (isBusy?.()) { status.textContent = "Finish your current activity before deleting your account."; return; }
        if (typed.value.trim() !== confirmation || !password.value) {
          status.textContent = "Enter your current password and type DELETE MY PACK ACCOUNT.";
          return;
        }
        pending = true;
        submit.disabled = true;
        status.textContent = "Deleting your account…";
        const request = { password: password.value, confirmation };
        password.value = "";
        let deleted = false;
        try {
          const { data, error } = await db.functions.invoke("pack-delete-account", { body: request });
          if (error || data?.deleted !== true) {
            let code;
            try { code = (await error?.context?.json())?.code; } catch {}
            status.textContent = ({
              wrong_password: "Password not accepted. Check your password and try again.",
              sign_in_required: "Sign in again before deleting your account.",
              try_later: "Too many attempts. Wait a few minutes before trying again.",
            })[code] || "PACK could not confirm deletion. Sign in again before retrying, or contact support.";
            return;
          }
          deleted = true;
          typed.value = "";
          delete request.password;
          status.textContent = "Your PACK account was deleted.";
          await onDeleted();
        } catch {
          status.textContent = deleted ? "Your PACK account was deleted. Close and reopen PACK." : "PACK could not confirm deletion. Sign in again before retrying, or contact support.";
        } finally {
          delete request.password;
          pending = deleted;
          submit.disabled = deleted;
        }
      });
      container.append(details);
    },
  };
})();
