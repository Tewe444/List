mergeInto(LibraryManager.library, {
  BTS_Vibrate: function (ms) {
    if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(ms);
  }
});
