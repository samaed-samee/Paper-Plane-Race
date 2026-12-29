'use strict';

/* =====================================================================
   8. BOOTSTRAP (WORKS EVEN IF LOAD EVENT ALREADY FIRED)
===================================================================== */
function boot() {
    initStandalonePWA();
    if (typeof THREE === 'undefined') {
        showError('Three.js failed to load. Please check your internet connection and reload.');
        return;
    }
    try {
        const game = new PaperPlaneGame();
        game.init();
        window.addEventListener('beforeunload', () => game.dispose());
    } catch (err) {
        console.error(err);
        showError('Game startup failed: ' + (err.message || err));
    }
}

if (document.readyState === 'complete') {
    boot();
} else {
    window.addEventListener('load', boot);
}
