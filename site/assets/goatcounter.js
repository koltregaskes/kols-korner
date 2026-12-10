(() => {
  if (location.origin !== 'https://koltregaskes.com' ||
      navigator.globalPrivacyControl === true ||
      navigator.doNotTrack === '1' ||
      navigator.webdriver) return;

  const collector = new URL('https://kols-korner.goatcounter.com/count');
  collector.searchParams.set('p', location.pathname);
  fetch(collector, {
    mode: 'no-cors',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true
  }).catch(() => {});
})();
