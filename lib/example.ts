// Loads the site's own sample track so a visitor can try a tool with one
// click. The file ships in public/sample/ and is fetched only when asked for.
export async function exampleFile(url: string, name: string): Promise<File> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`example unavailable (${res.status})`);
  const blob = await res.blob();
  const type = url.endsWith(".mp3") ? "audio/mpeg" : "audio/wav";
  return new File([blob], name, { type });
}
