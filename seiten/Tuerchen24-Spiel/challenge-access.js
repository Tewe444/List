/* Client-side check for the protected Door 24 game folder. */
(function () {
  const requiredDays = Array.from({ length: 23 }, (_, index) => index + 1).filter(day => day !== 10 && day !== 15);
  let allowed = false;
  try {
    const opened = JSON.parse(localStorage.getItem('skyKalenderOpenedDoors') || '[]');
    const completed = JSON.parse(localStorage.getItem('skyKalenderCompletedDoors') || '[]');
    allowed = Array.isArray(opened) && opened.includes(24) && Array.isArray(completed) && requiredDays.every(day => completed.includes(day));
  } catch { allowed = false; }
  if (!allowed) window.location.replace('../index.html');
})();
