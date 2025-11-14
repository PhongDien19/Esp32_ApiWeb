require('dotenv').config();
const express = require('express');
const admin = require('firebase-admin');
const bodyParser = require('body-parser');
const cors = require('cors'); // Nếu cần thiết

// ####################################################################
// 1. CẤU HÌNH FIREBASE ADMIN SDK
// ####################################################################

// Đọc Firebase credentials từ biến môi trường
let serviceAccount;
if (process.env.FIREBASE_SERVICE_ACCOUNT) {
  // Đọc từ biến môi trường (JSON string)
  serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
} else if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY_PATH) {
  // Đọc từ file path được chỉ định trong biến môi trường
  serviceAccount = require(process.env.FIREBASE_SERVICE_ACCOUNT_KEY_PATH);
} else {
  throw new Error("FIREBASE_SERVICE_ACCOUNT hoặc FIREBASE_SERVICE_ACCOUNT_KEY_PATH phải được cấu hình trong biến môi trường");
}

// URL Realtime Database từ biến môi trường hoặc giá trị mặc định
const FIREBASE_DATABASE_URL = process.env.FIREBASE_DATABASE_URL || "https://esp32-327e6-default-rtdb.asia-southeast1.firebasedatabase.app/"; 

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: FIREBASE_DATABASE_URL
});

const db = admin.database();
const app = express();

// Sử dụng Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// ####################################################################
// 2. ĐỊNH NGHĨA ENDPOINT ĐIỀU KHIỂN
// ####################################################################

/**
 * Endpoint nhận yêu cầu POST từ Ứng dụng Android để điều khiển đèn.
 * Dữ liệu mong đợi: { "status": "ON" | "OFF" }
 */
app.post('/api/control_light', async (req, res) => {
  // Lấy trạng thái mới từ Body của yêu cầu POST
  const { status } = req.body; 

  // Xác thực dữ liệu đầu vào
  if (!status || (status !== 'ON' && status !== 'OFF')) {
    console.error("Lỗi: Trạng thái không hợp lệ:", status);
    return res.status(400).send({ 
        success: false, 
        message: "Trạng thái đèn phải là 'ON' hoặc 'OFF'." 
    });
  }

  try {
    // Đường dẫn trong Realtime Database mà ESP32 đang lắng nghe
    const dbPath = 'control/light_status'; 
    
    // Cập nhật trạng thái lên Firebase (Admin SDK bypasses Rules)
    await db.ref(dbPath).set(status);
    
    console.log(`[LOG] Đã cập nhật trạng thái đèn thành: ${status}`);

    // Gửi phản hồi thành công về Ứng dụng Android
    res.status(200).send({ 
        success: true, 
        message: `Đã gửi lệnh thành công. Đèn đang ở trạng thái: ${status}` 
    });
    
  } catch (error) {
    console.error("Lỗi Server khi cập nhật Firebase:", error);
    res.status(500).send({ 
        success: false, 
        message: "Lỗi nội bộ Server khi kết nối Firebase." 
    });
  }
});

app.get('/api/status', async (req, res) => {
  try {
      const dbPath = 'control/light_status';
      // Đọc giá trị hiện tại từ Firebase
      const snapshot = await db.ref(dbPath).once('value');
      const currentStatus = snapshot.val() || 'OFF'; // Mặc định là OFF nếu không có dữ liệu

      res.status(200).send({
          status: currentStatus,
          message: "Trạng thái hiện tại của đèn."
      });

  } catch (error) {
      console.error("Lỗi Server khi đọc Firebase:", error);
      res.status(500).send({
          status: 'ERROR',
          message: "Lỗi nội bộ Server khi đọc trạng thái."
      });
  }
});

// ####################################################################
// 3. KHỞI CHẠY SERVER
// ####################################################################

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Web API đang chạy trên cổng ${PORT}`);
  console.log(`Địa chỉ test: http://localhost:${PORT}/api/control_light`);
});