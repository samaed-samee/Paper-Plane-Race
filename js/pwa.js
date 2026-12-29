'use strict';

/* =====================================================================
   9. STANDALONE PWA REGISTRATION & TOP INSTALL BANNER
===================================================================== */
function initStandalonePWA() {
    const INSTALLED_KEY = 'ppr_pwa_installed';
    const banner = document.getElementById('pwa-install-banner');
    const btnInstall = document.getElementById('btn-pwa-install');
    const btnDismiss = document.getElementById('btn-pwa-dismiss');
    const hint = document.getElementById('pwa-ios-hint');

    // Register Service Worker for offline & installable standalone support
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    }

    if (!banner || !btnInstall || !btnDismiss) return;

    const isStandaloneMode = () => {
        try {
            return window.matchMedia('(display-mode: standalone)').matches
                || window.matchMedia('(display-mode: fullscreen)').matches
                || window.navigator.standalone === true;
        } catch (_) {
            return false;
        }
    };

    const isInstalled = () => {
        if (isStandaloneMode()) {
            try { localStorage.setItem(INSTALLED_KEY, '1'); } catch (_) {}
            return true;
        }
        try {
            return localStorage.getItem(INSTALLED_KEY) === '1';
        } catch (_) {
            return false;
        }
    };

    let deferredPrompt = null;
    let dismissedThisLoad = false;
    let sheenPlayed = false;

    const hideBanner = () => {
        banner.classList.remove('visible');
        banner.classList.remove('sheen-once');
        if (hint) hint.classList.remove('visible');
    };

    const markInstalled = () => {
        try { localStorage.setItem(INSTALLED_KEY, '1'); } catch (_) {}
        deferredPrompt = null;
        hideBanner();
    };

    const showBanner = () => {
        if (dismissedThisLoad || isInstalled()) return;
        if (!banner.classList.contains('visible')) {
            banner.classList.add('visible');
            if (!sheenPlayed) {
                sheenPlayed = true;
                // Trigger one-time diagonal glass reflection sweep on load
                banner.classList.add('sheen-once');
                const card = banner.querySelector('.pwa-banner-card');
                if (card) {
                    card.addEventListener('animationend', () => {
                        banner.classList.remove('sheen-once');
                    }, { once: true });
                }
            }
        }
    };

    // Permanently hide if already installed or running as standalone app
    if (isInstalled()) {
        hideBanner();
        return;
    }

    // Capture native install prompt on Chromium / Android browsers
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        showBanner();
    });

    // Permanently hide once installed
    window.addEventListener('appinstalled', markInstalled);
    try {
        const dmQuery = window.matchMedia('(display-mode: standalone)');
        const onDmChange = (e) => { if (e.matches) markInstalled(); };
        if (dmQuery.addEventListener) dmQuery.addEventListener('change', onDmChange);
        else if (dmQuery.addListener) dmQuery.addListener(onDmChange);
    } catch (_) {}

    // Install button action
    btnInstall.addEventListener('click', async () => {
        if (deferredPrompt) {
            const promptEvent = deferredPrompt;
            deferredPrompt = null;
            try {
                promptEvent.prompt();
                const choice = await promptEvent.userChoice;
                if (choice && choice.outcome === 'accepted') {
                    markInstalled();
                }
            } catch (_) {}
            return;
        }
        if (hint) {
            const ua = navigator.userAgent || '';
            const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
            hint.textContent = isIOS
                ? 'Tap Share ↑ then choose "Add to Home Screen" to install.'
                : 'Open your browser menu (⋮) and choose "Install app" or "Add to Home Screen".';
            hint.classList.toggle('visible');
        }
    });

    // Dismiss hides ONLY for this page load (never persisted — shows again on refresh!)
    btnDismiss.addEventListener('click', () => {
        dismissedThisLoad = true;
        hideBanner();
    });

    // Show on every fresh load if not installed yet
    setTimeout(showBanner, 180);
}
