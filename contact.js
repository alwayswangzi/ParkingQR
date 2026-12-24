// Optional plate check for web stickers. A visible license plate is not a secret.
// v2 fragment = base64url(salt[16] || IV[12] || encrypted 11 ASCII digits || GCM tag[16]).
const PlateContact = (() => {
    const version = '#v2.';
    const encoder = new TextEncoder();

    function normalize(value) {
        const plate = value.normalize('NFKC').trim().toUpperCase();
        return /^[A-Z0-9]{4}$/.test(plate) ? plate : '';
    }

    async function derive(plate, salt) {
        const material = await crypto.subtle.importKey('raw', encoder.encode(plate), 'PBKDF2', false, [
            'deriveKey',
        ]);
        return crypto.subtle.deriveKey(
            { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
            material,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt']
        );
    }

    async function seal(phone, plate) {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const key = await derive(plate, salt);
        const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(phone));
        const packed = String.fromCharCode(...salt, ...iv, ...new Uint8Array(data));
        return version + btoa(packed).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function valid(fragment) {
        return /^#v2\.[A-Za-z0-9_-]{74}$/.test(fragment);
    }

    async function unseal(fragment, plate) {
        if (!valid(fragment)) throw new Error('链接格式有误');
        const raw = atob(fragment.slice(version.length).replace(/-/g, '+').replace(/_/g, '/'));
        const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
        const key = await derive(plate, bytes.slice(0, 16));
        const data = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: bytes.slice(16, 28) },
            key,
            bytes.slice(28)
        );
        const phone = new TextDecoder().decode(data);
        if (!/^1[3-9]\d{9}$/.test(phone)) throw new Error('号码格式有误');
        return phone;
    }

    return { normalize, seal, unseal, valid };
})();
