/* global window, document, performance, console */
/*
 * The boot shell in index.html spins while the bundle downloads. It used to spin
 * forever when the bundle never arrived: a reset connection or a 404 from a
 * stale service worker left the page animating with no words, no retry, and only
 * a console error (measured empty at 12 s and 14 s after `ERR_CONNECTION_RESET`).
 *
 * The first version answered that with a 12 s deadline, which then declared a
 * *working* download dead: on 120 kbps the shell flipped to "did not load" at
 * 14.02 s while the app committed at 18.37 s, and the retry button threw away
 * the 245 kB chunk that was already in flight and started it again (a second
 * false failure at 27.39 s, the app at 32.4 s). A deadline cannot tell a slow
 * link from a broken one, so this version only fails on evidence:
 *
 *   - the entry script fired `error` (404, reset connection), or
 *   - the entry script finished downloading (Resource Timing `responseEnd`) and
 *     the app still did not commit, which is a parse or runtime failure, or
 *   - a window error reached us.
 *
 * While the chunk is still in flight it keeps waiting and says so in words.
 * This is a classic script on purpose: it has to run when the module graph does
 * not, so it cannot live in src/ where it would be part of the same chunk.
 */
(function () {
  var GRACE_AFTER_DOWNLOAD_MS = 6000;
  var SLOW_AFTER_MS = 8000;
  // Only used where Resource Timing is unavailable, so it is deliberately long:
  // a late failure is better than a false one.
  var BLIND_DEADLINE_MS = 45000;

  var boot = function () {
    return document.getElementById("boot");
  };
  var started = Date.now();
  var failed = false;
  var downloadEnded = false;
  var downloadEndedAt = 0;

  function appIsOnScreen() {
    var root = document.getElementById("root");
    return !root || root.childElementCount > 0;
  }

  function setStatus(text) {
    var status = document.querySelector("#boot .boot-status");
    if (status && status.textContent !== text) status.textContent = text;
  }

  function entryScript() {
    return document.querySelector('script[type="module"][src]');
  }

  function entryTiming() {
    var entry = entryScript();
    if (!entry || !window.performance || !performance.getEntriesByName) return undefined;
    var name = entry.src;
    var list = performance.getEntriesByName(name);
    if (list && list.length > 0) return list[list.length - 1];
    // `load` (or a redirect) can rename the entry; the resource list still has it.
    var resources = performance.getEntriesByType ? performance.getEntriesByType("resource") : [];
    for (var i = 0; i < resources.length; i += 1) {
      if (resources[i].name === name) return resources[i];
    }
    return undefined;
  }

  function fail(reason) {
    var shell = boot();
    // A shell that is already gone, or an app that committed late, is not a
    // failure: the slow link resolved, and the shell's own remover has run.
    if (failed || !shell || appIsOnScreen() || shell.classList.contains("boot-failed")) return;
    failed = true;

    shell.setAttribute("role", "alert");
    shell.classList.add("boot-failed");

    var progress = shell.querySelector(".boot-progress");
    if (progress) progress.remove();
    var status = shell.querySelector(".boot-status");
    if (status) status.remove();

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

    shell.appendChild(message);
    shell.appendChild(fallback);
    shell.appendChild(retry);
    retry.focus();

    if (reason) console.warn("[WebMPC] boot failure:", reason);
  }

  function check() {
    // Once the app owns the screen, or after a failure, the shell has nothing
    // left to watch: stop the timer instead of polling for the life of the tab.
    if (failed || appIsOnScreen()) {
      window.clearInterval(poller);
      return;
    }

    var timing = entryTiming();
    if (timing && timing.responseEnd > 0) {
      if (!downloadEnded) {
        downloadEnded = true;
        downloadEndedAt = Date.now();
        // The bytes are here; only execution can be the problem now, and a
        // parse error arrives as a window error. Give it a moment, then say so.
        setStatus("アプリを起動しています… / Starting…");
      }
      if (Date.now() - downloadEndedAt > GRACE_AFTER_DOWNLOAD_MS) fail("script downloaded, app did not commit");
      return;
    }

    var elapsed = Date.now() - started;
    if (elapsed > SLOW_AFTER_MS) {
      // Honest about the wait without pretending to know how much is left: a
      // progress bar cannot be driven from Resource Timing mid-stream.
      setStatus("アプリを読み込み中です… 通信状況によっては時間がかかります / Still loading…");
    }
    if (!window.performance || !performance.getEntriesByName) {
      if (elapsed > BLIND_DEADLINE_MS) fail("no resource timing, deadline exceeded");
    }
  }

  var poller = window.setInterval(check, 500);
  check();

  // A resource error fires on the script element itself and never reaches
  // window, so the listener has to sit on the tag. This script may run before
  // the tag has been parsed, hence the short poll.
  var armed = false;
  function arm() {
    if (armed) {
      window.clearInterval(armPoller);
      return;
    }
    var entry = entryScript();
    if (!entry) return;
    armed = true;
    window.clearInterval(armPoller);
    entry.addEventListener("error", function () {
      fail("entry script error");
    });
  }
  var armPoller = window.setInterval(arm, 100);
  arm();

  // Scripts that load and then throw do reach window.
  window.addEventListener("error", function (event) {
    if (event && event.target && event.target.tagName === "SCRIPT") {
      fail("script error");
      return;
    }
    if (!appIsOnScreen()) fail("window error");
  });

  // `load` only fires once every request has settled, including the bundle, so
  // it is a real signal that the download is over. Module scripts are deferred
  // and block `load`, so an app that still has not committed six seconds later
  // failed to execute rather than to download.
  window.addEventListener("load", function () {
    window.setTimeout(function () {
      if (!appIsOnScreen()) fail("load settled without an app");
    }, GRACE_AFTER_DOWNLOAD_MS);
  });
})();
