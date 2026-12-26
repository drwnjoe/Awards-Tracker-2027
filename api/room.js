module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    return res.status(500).json({ error: "Missing Upstash environment variables" });
  }

  const parsedUrl = new URL(req.url, "http://localhost");
  const roomId = (req.query?.id || parsedUrl.searchParams.get("id") || "").trim();

  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(roomId)) {
    return res.status(400).json({ error: "Invalid room id" });
  }

  const redisKey = `room:${roomId}`;

  async function runRedis(command) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
    });

    if (!response.ok) {
      throw new Error(`Upstash error: ${response.status}`);
    }
    return response.json();
  }

  try {
    if (req.method === "GET") {
      const result = await runRedis(["GET", redisKey]);
      const data = result.result ? JSON.parse(result.result) : null;
      return res.status(200).json({ data });
    }

    if (req.method === "POST") {
      const payload = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      if (!payload || typeof payload !== "object") {
        return res.status(400).json({ error: "Request body must be JSON" });
      }
      await runRedis(["SET", redisKey, JSON.stringify(payload)]);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
