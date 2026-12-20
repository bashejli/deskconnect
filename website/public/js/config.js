(() => {
  // Ndrysho këtu emrin tënd të përdoruesit në GitHub (username)
  const GH_USER = 'PERDORUESI';
  // Repo-ja publike ku ngarkon installer-in në Releases
  const RELEASES_REPO = 'deskconnect-releases';

  const ready = GH_USER && GH_USER !== 'PERDORUESI';
  const base = 'https://github.com/' + GH_USER + '/' + RELEASES_REPO;

  window.SITE = {
    // faqja e Agent-it në PC (porta e parazgjedhur)
    AGENT_LOCAL_URL: 'http://localhost:4455/',

    // shkarkimi i installer-it dhe faqja e versioneve
    DOWNLOAD_URL: ready ? base + '/releases/latest/download/DeskConnect-Setup.exe' : '',
    RELEASES_URL: ready ? base + '/releases/latest' : '',

    // linqet e aplikacioneve: kur janë bosh, butoni del "së shpejti"
    PLAY_STORE_URL: '',
    APP_STORE_URL: '',
  };
})();