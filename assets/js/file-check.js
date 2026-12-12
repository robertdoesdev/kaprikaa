// Modules cannot load from file://, so explain how to run the site.
if (window.location.protocol === 'file:') {
  const note = document.createElement('p');
  note.className = 'notice';
  note.textContent = 'To use KAPRIKA, run "node tools/serve.mjs" in the project folder, then open http://localhost:4173';
  document.body.prepend(note);
}
