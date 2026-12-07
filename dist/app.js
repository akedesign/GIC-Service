const form = document.getElementById('login-form');
const username = document.getElementById('username');
const password = document.getElementById('password');
const message = document.getElementById('message');
const toggle = document.getElementById('toggle-password');
const loginView = document.getElementById('login-view');
const successView = document.getElementById('success-view');
function clearError() {
  message.textContent = '';
  username.removeAttribute('aria-invalid');
  password.removeAttribute('aria-invalid');
}
function hidePassword() {
  password.type = 'password';
  toggle.setAttribute('aria-label', 'Show password');
  toggle.setAttribute('aria-pressed', 'false');
  document.getElementById('eye-slash').setAttribute('hidden', '');
}
toggle.addEventListener('click', () => {
  if (password.type === 'text') return hidePassword();
  password.type = 'text';
  toggle.setAttribute('aria-label', 'Hide password');
  toggle.setAttribute('aria-pressed', 'true');
  document.getElementById('eye-slash').removeAttribute('hidden');
});
form.addEventListener('input', clearError);
form.addEventListener('submit',async event=>{event.preventDefault();const button=form.querySelector('[type="submit"]');if(button.disabled)return;clearError();button.disabled=true;try{await GicAccounts.login(username.value,password.value);
  const account=GicAccounts.current();
  if(account)sessionStorage.removeItem('gic.notification-voice.'+account.id);
  password.value='';hidePassword();window.location.assign('dashboard.html');}catch(e){message.textContent=e.message;username.setAttribute('aria-invalid','true');password.setAttribute('aria-invalid','true');password.focus();}finally{button.disabled=false;}});
document.getElementById('logout').addEventListener('click', () => {
  form.reset();
  clearError();
  hidePassword();
  successView.hidden = true;
  loginView.hidden = false;
  username.focus();
});
