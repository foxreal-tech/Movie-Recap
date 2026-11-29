import admin from "firebase-admin";

function response(status, data) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

function getFirebaseAuth() {
  if (!admin.apps.length) {
    const projectId = Netlify.env.get("FIREBASE_PROJECT_ID");
    const clientEmail = Netlify.env.get("FIREBASE_CLIENT_EMAIL");
    const privateKey = Netlify.env.get("FIREBASE_PRIVATE_KEY")?.replace(/\\n/g, "\n");
    if (!projectId || !clientEmail || !privateKey) {
      const error = new Error("Firebase Admin credentials are not configured.");
      error.status = 503;
      throw error;
    }
    admin.initializeApp({
      credential: admin.credential.cert({ projectId, clientEmail, privateKey })
    });
  }
  return admin.auth();
}

const clean = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";

export default async function handler(request) {
  if (request.method !== "POST") return response(405, { success: false, error: "POST method only." });
  try {
    const authorization = request.headers.get("authorization") || "";
    if (!authorization.startsWith("Bearer ")) return response(401, { success: false, error: "Please sign in first." });
    const user = await getFirebaseAuth().verifyIdToken(authorization.slice(7).trim(), true);
    const raw = await request.text();
    if (raw.length > 90000) return response(413, { success: false, error: "Request too large." });
    const body = JSON.parse(raw || "{}");
    const movieTitle = clean(body.movieTitle, 180);
    const synopsis = clean(body.synopsis, 6500);
    const genre = clean(body.genre, 80);
    const style = clean(body.style, 180);
    const duration = [45, 60, 90].includes(Number(body.duration)) ? Number(body.duration) : 60;
    if (!movieTitle || synopsis.length < 40) {
      return response(400, { success: false, error: "Movie title and a synopsis of at least 40 characters are required." });
    }

    const apiKey = Netlify.env.get("OPENAI_API_KEY");
    if (!apiKey) return response(503, { success: false, error: "OPENAI_API_KEY is not configured in Netlify." });
    const prompt = `သင်သည် မြန်မာဘာသာ Movie Recap Script Writer ဖြစ်သည်။ အသုံးပြုသူပေးထားသော အချက်အလက်ကိုသာ အခြေခံပြီး ${duration} စက္ကန့်စာ short recap တစ်ခုရေးပါ။
Movie: ${movieTitle}
Genre: ${genre}
Style: ${style}
User-provided synopsis:
${synopsis}

စည်းမျဉ်းများ:
- မြန်မာဘာသာ သဘာဝကျသော စကားပြောဟန်ဖြင့်ရေးပါ။
- မပေးထားသော ဇာတ်ကွက်၊ ဇာတ်ကောင်၊ အဆုံးသတ် သို့မဟုတ် twist ကို မတီထွင်ပါနှင့်။
- မူရင်းရုပ်ရှင် dialogue သို့မဟုတ် ဇာတ်ညွှန်းကို မကူးယူပါနှင့်။ ကိုယ်ပိုင်စကားဖြင့် အကျဉ်းချုပ်ရေးပါ။
- Hook တစ်ကြောင်း၊ Narration၊ Scene plan ၄ မှ ၆ ခန်း၊ Subtitle၊ TikTok caption နှင့် hashtags ထုတ်ပေးပါ။
- အချက်အလက်မပြည့်စုံပါက spoiler မဖန်တီးပါနှင့်။
JSON object တစ်ခုတည်း ပြန်ပေးပါ။ Keys: hook, title, narration, scenes, subtitles, caption, hashtags. Value အားလုံး string ဖြစ်ရမည်။`;

    const ai = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: Netlify.env.get("OPENAI_MODEL") || "gpt-4o-mini",
        temperature: 0.7,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "Create original Burmese short-form movie recap drafts. Use only user-provided story facts and return valid JSON." },
          { role: "user", content: prompt }
        ]
      })
    });
    const result = await ai.json();
    if (!ai.ok) {
      console.error("OpenAI error", ai.status, result?.error?.type || "unknown");
      return response(502, { success: false, error: "AI service request failed. Check the API key and model access." });
    }
    const content = result.choices?.[0]?.message?.content;
    if (!content) return response(502, { success: false, error: "AI returned an empty response." });
    const data = JSON.parse(content);
    for (const key of ["hook", "title", "narration", "scenes", "subtitles", "caption", "hashtags"]) {
      data[key] = typeof data[key] === "string" ? data[key].slice(0, 12000) : "";
    }
    return response(200, { success: true, uid: user.uid, data });
  } catch (error) {
    const status = error.status || (error instanceof SyntaxError ? 400 : 500);
    console.error("Movie recap function error:", error.message);
    return response(status, { success: false, error: status === 401 ? "Your session expired. Please sign in again." : status >= 500 ? "Server setup or AI service error. Check Netlify environment variables." : error.message });
  }
}
