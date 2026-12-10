/**
 * Prints a fresh VAPID key pair for Web Push. Run `npm run push:keys` and copy the three lines into the API `.env`
 * (never into git). The public key is shared with browsers; keep the private key secret. Changing the pair makes
 * every registered device stop receiving pushes until its family turns the notice on again.
 */
import webpush from "web-push";

const { publicKey, privateKey } = webpush.generateVAPIDKeys();
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
console.log("VAPID_SUBJECT=mailto:contacto@tu-dominio.example   # contacto real de la alcaldía para los servicios push");
