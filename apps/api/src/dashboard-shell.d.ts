/** The dashboard's built `index.html`, which `nitro.config.ts` reads when it builds the server. */
declare module '#dashboard-shell' {
  const html: string;
  export default html;
}
