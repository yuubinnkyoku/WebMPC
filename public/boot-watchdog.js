/* global window, document */
/*
 * The boot shell in index.html spins while the bundle downloads. It used to spin
 * forever when the bundle never arrived: a reset connection or a 404 from a
 * stale service worker left the page animating with no words, no retry, and only
 * a console error (measured empty at 12 s and 14 s after `ERR_CONNECTION_RESET`).
 *
 * This is a classic script on purpose. It has to run when the module graph does
 * not, so it cannot live in src/ where it would be part of the same chunk.
 */
(function () {
  var TIMEOUT_MS = 12000;
  var timer = window.setTimeout(fail, TIMEOUT_MS);
  var armed = false;

  function appIsOnScreen() {
    var root = document.getElementById("root");
    return !root || root.childElementCount > 0;
  }

  function fail() {
    var boot = document.getElementById("boot");
    // A shell that is already gone, or an app that committed late, is not a
    // failure: the slow link resolved, and the shell's own remover has run.
    if (!boot || appIsOnScreen() || boot.classList.contains("boot-failed")) return;
    window.clearTimeout(timer);
    window.clearInterval(poller);

    boot.removeAttribute("aria-hidden");
    boot.setAttribute("role", "alert");
    boot.classList.add("boot-failed");

    var progress = boot.querySelector(".boot-progress");
    if (progress) progress.remove();

    var message = document.createElement("p");
    message.className = "boot-message";
    message.textContent = "アプリを読み込めませんでした。通信状況を確認して、再読み込みしてください。";

    var fallback = document.createElement("p");
    fallback.className = "boot-message";
    fallback.lang = "en";
    fallback.textContent = "WebMPC did not load. Check your connection, then reload.";

    var retry = document.createElement("button");
    retry.type = "button";
    retry.className = "boot-retry";
    retry.textContent = "再読み込み";
    retry.addEventListener("click", function () {
      window.location.reload();
    });

    boot.appendChild(message);
    boot.appendChild(fallback);
    boot.appendChild(retry);
    retry.focus();
  }

  // A resource error fires on the script element itself and never reaches
  // window, so the listener has to sit on the tag. This script may run before
  // the tag has been parsed, hence the short poll.
  function arm() {
    if (armed) {
      window.clearInterval(poller);
      return;
    }
    var entry = document.querySelector('script[type="module"][src]');
    if (!entry) return;
    armed = true;
    window.clearInterval(poller);
    entry.addEventListener("error", fail);
  }

  var poller = window.setInterval(arm, 100);
  arm();

  // `load` only fires once every request has settled, including the bundle: a
  // few seconds of silence after it means the bundle failed rather than crawled.
  window.addEventListener("load", function () {
    window.setTimeout(fail, 4000);
  });

  // Scripts that load and then throw do reach window.
  window.addEventListener("error", fail);
})();
