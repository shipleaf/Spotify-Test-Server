import express from "express";
import axios from "axios";
import cors from "cors";
import dotenv from "dotenv";
import qs from "qs";

// 🔹 감성별 프리셋: 검색 쿼리 + energy / valence 범위
const moodPresets = {
  chill: {
    query: "chill lofi",
    energy: [0.0, 0.5],
    valence: [0.3, 0.8],
  },
  upbeat: {
    query: "upbeat pop",
    energy: [0.6, 1.0],
    valence: [0.5, 1.0],
  },
  sad: {
    query: "sad acoustic",
    energy: [0.0, 0.4],
    valence: [0.0, 0.5],
  },
  focus: {
    query: "lofi beats",
    energy: [0.2, 0.6],
    valence: [0.3, 0.7],
  },
};

function getMoodPreset(rawMood) {
  const mood = String(rawMood || "chill").toLowerCase();
  return moodPresets[mood] || moodPresets["chill"];
}

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// .env에서 값 읽어오기
const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;

const redirectUri = process.env.SPOTIFY_REDIRECT_URI;
const frontendUri = process.env.SPOTIFY_FRONTEND_URI;
const scope =
  "user-read-email user-read-private user-read-playback-state user-modify-playback-state streaming";

// Access Token 발급 함수
async function getAccessToken() {
  const tokenUrl = "https://accounts.spotify.com/api/token";

  const data = qs.stringify({
    grant_type: "client_credentials",
  });

  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
    Authorization:
      "Basic " +
      Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64"),
  };

  const response = await axios.post(tokenUrl, data, { headers });
  return response.data.access_token;
}

app.get("/callback", async (req, res) => {
  const code = req.query.code || null;
  const error = req.query.error;

  if (error) {
    console.error("Spotify auth error:", error);
    return res.redirect(frontendUri + "/?error=spotify_auth_error");
  }

  try {
    const tokenUrl = "https://accounts.spotify.com/api/token";

    const data = qs.stringify({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
    });

    const response = await axios.post(tokenUrl, data, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });

    const { access_token, refresh_token, expires_in } = response.data;

    // ⭐ 개발용 편의: 토큰을 쿼리 파라미터로 프론트에 전달
    const params = new URLSearchParams({
      access_token,
      refresh_token,
      expires_in: String(expires_in),
    });

    return res.redirect(frontendUri + "/spotify-success?" + params.toString());
  } catch (err) {
    console.error("Error getting tokens:", err.response?.data || err.message);
    return res.redirect(frontendUri + "/?error=token_error");
  }
});

app.get("/login", (req, res) => {
  const state = Math.random().toString(36).substring(2, 15); // CSRF 방지용 랜덤 문자열 (실제로는 저장해두는 게 좋음)

  const params = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    scope,
    redirect_uri: redirectUri,
    state,
  });

  res.redirect("https://accounts.spotify.com/authorize?" + params.toString());
});

// 추천 API (Vue가 여기로 요청함)
// 추천 API (Vue가 여기로 요청함) - Get Recommendations 사용
// 추천 API v2 (Search + Audio Features 기반)
// 🔹 기존 추천 API 대신 "검색" API로 변경
// GET /api/recommend?q=검색어
app.get("/api/recommend", async (req, res) => {
  try {
    const token = await getAccessToken();

    const searchRes = await axios.get("https://api.spotify.com/v1/search", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      params: {
        q: "박효신", // 🔥 수정된 부분
        type: "track",
        limit: 10,
        market: "KR",
      },
    });

    res.json({
      tracks: searchRes.data.tracks, // type='album'이면 albums로 응답됨
    });
  } catch (err) {
    console.error("Spotify Search Error status:", err.response?.status);
    console.error("Spotify Search Error data:", err.response?.data);
    res.status(500).json({ error: "Spotify search failed" });
  }
});

const PORT = 3001;

app.listen(PORT, () => {
  console.log(`🚀 Spotify backend running on http://localhost:${PORT}`);
});
