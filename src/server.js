import express from 'express';
import cors from 'cors';

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

// API kiểm tra server
app.get('/api/status', (req, res) => {
  res.json({ message: "Server AGU Thrift đang hoạt động mượt mà!" });
});

app.listen(PORT, () => {
  console.log(`Server đang chạy tại http://localhost:${PORT}`);
});