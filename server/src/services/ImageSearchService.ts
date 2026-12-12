export interface ImageSearchResult {
  title: string;
  image: string;
  thumbnail: string;
  source: string;
  width: number;
  height: number;
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export class ImageSearchService {
  static async searchImages(query: string): Promise<ImageSearchResult[]> {
    const q = query.trim();
    if (!q) return [];

    // Step 1: Fetch vqd token from DuckDuckGo HTML
    const initialRes = await fetch(
      `https://duckduckgo.com/?q=${encodeURIComponent(q)}&iax=images&ia=images`,
      {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html',
        },
      }
    );
    if (!initialRes.ok) {
      throw new Error(`DuckDuckGo initial request failed: ${initialRes.status}`);
    }
    const html = await initialRes.text();
    const vqdMatch =
      html.match(/vqd=["']([^"']+)["']/) ||
      html.match(/vqd=([0-9a-zA-Z_-]+)/);

    if (!vqdMatch?.[1]) {
      return [];
    }

    const vqd = vqdMatch[1];

    // Step 2: Query DuckDuckGo /i.js endpoint
    const apiUrl = `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(
      q
    )}&vqd=${encodeURIComponent(vqd)}&f=,,,,,&p=1`;

    const imgRes = await fetch(apiUrl, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
        Referer: 'https://duckduckgo.com/',
      },
    });
    if (!imgRes.ok) {
      throw new Error(`DuckDuckGo image API failed: ${imgRes.status}`);
    }

    const data = (await imgRes.json()) as {
      results?: Array<{
        title?: string;
        image?: string;
        thumbnail?: string;
        source?: string;
        width?: number;
        height?: number;
      }>;
    };

    return (data.results ?? []).slice(0, 30).map((r) => ({
      title: r.title || '',
      image: r.image || '',
      thumbnail: r.thumbnail || r.image || '',
      source: r.source || '',
      width: r.width || 0,
      height: r.height || 0,
    }));
  }
}
