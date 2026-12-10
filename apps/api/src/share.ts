/** Bild der Linkvorschau (Messenger, soziale Netze); die Angabe braucht eine absolute Adresse. */
export const shareTags = (origin: string) => `<meta property="og:image" content="${origin}/og-image.jpg" />
    <meta property="og:image:width" content="1024" />
    <meta property="og:image:height" content="500" />
    <meta name="twitter:card" content="summary_large_image" />`;
