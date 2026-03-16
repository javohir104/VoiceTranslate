const CACHE_NAME = "voice-translate-v1";

const urlsToCache = [
    "/",
    "/index.html",
    "/style.css",
    "/main.js"
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(urlsToCache))
    );
});

self.addEventListener("fetch", (event) => {
    event.respondWith(
        caches.match(event.request)
            .then((response) => {
                return response || fetch(event.request);
            })
    );
});



if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("service-worker.js")
            .then(() => console.log("Service Worker ishlayapti"))
            .catch(err => console.log("Service Worker xato:", err));
    });
}