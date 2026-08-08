// Backend misoli (Express + PostgreSQL)
app.get('/api/analytics/revenue', async (req, res) => {
    try {
        // Sana bo'yicha tushumlarni yig'ish SQL so'rovi
        const query = `
            SELECT DATE(created_at) as date, SUM(amount) as total 
            FROM transactions 
            GROUP BY DATE(created_at) 
            ORDER BY date ASC;
        `;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
