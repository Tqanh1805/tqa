var express = require("express");
var router = express.Router();
const path = require('path')
const fs   = require('fs')
let { validatedResult, CreateAnUserValidator, ModifyAnUserValidator } = require('../utils/validator')
let userModel = require("../schemas/users");
let roleModel = require("../schemas/roles");
let userController = require('../controllers/users')
let { CheckLogin, CheckRole } = require('../utils/authHandler')
let { sendPasswordEmail } = require('../utils/mailHandler')
const crypto = require('crypto')

// Hàm sinh password ngẫu nhiên 16 ký tự
function generatePassword(length = 16) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
  const bytes = crypto.randomBytes(length);
  let password = '';
  for (let i = 0; i < length; i++) {
    password += chars[bytes[i] % chars.length];
  }
  return password;
}

router.get("/", CheckLogin,CheckRole("ADMIN", "USER"), async function (req, res, next) {
    let users = await userModel
      .find({ isDeleted: false })
    res.send(users);
  });

router.get("/:id", async function (req, res, next) {
  try {
    let result = await userModel
      .find({ _id: req.params.id, isDeleted: false })
    if (result.length > 0) {
      res.send(result);
    }
    else {
      res.status(404).send({ message: "id not found" });
    }
  } catch (error) {
    res.status(404).send({ message: "id not found" });
  }
});

router.post("/", CreateAnUserValidator, validatedResult, async function (req, res, next) {
  try {
    let newItem = await userController.CreateAnUser(
      req.body.username, req.body.password, req.body.email, req.body.role,
      req.body.fullName, req.body.avatarUrl, req.body.status, req.body.loginCount)
    res.send(newItem);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.put("/:id", ModifyAnUserValidator, validatedResult, async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate(id, req.body, { new: true });

    if (!updatedItem) return res.status(404).send({ message: "id not found" });

    let populated = await userModel
      .findById(updatedItem._id)
    res.send(populated);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.delete("/:id", async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate(
      id,
      { isDeleted: true },
      { new: true }
    );
    if (!updatedItem) {
      return res.status(404).send({ message: "id not found" });
    }
    res.send(updatedItem);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

/**
 * POST /api/v1/users/import
 * Không cần body — server tự đọc file users_import.json,
 * tạo user với role='user', sinh password 16 ký tự ngẫu nhiên, gửi email.
 */
router.post("/import", async function (req, res, next) {
  try {
    // ── Đọc danh sách user từ file ────────────────────────────────────────────
    const filePath = path.join(__dirname, '..', 'users_import.json');
    const usersData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

    if (!Array.isArray(usersData) || usersData.length === 0) {
      return res.status(400).send({ message: 'File users_import.json rỗng hoặc sai định dạng.' });
    }

    // Tìm role 'user'
    const userRole = await roleModel.findOne({ name: 'user' });
    if (!userRole) {
      return res.status(400).send({
        message: "Không tìm thấy role 'user' trong database. Hãy tạo role trước."
      });
    }

    const results = [];

    for (const userData of usersData) {
      const { username, email } = userData;

      // Kiểm tra field bắt buộc
      if (!username || !email) {
        results.push({ username, email, status: 'error', reason: 'Thiếu username hoặc email' });
        continue;
      }

      try {
        // Kiểm tra trùng lặp
        const existing = await userModel.findOne({
          $or: [{ username }, { email }]
        });

        if (existing) {
          results.push({ username, email, status: 'skipped', reason: 'Username hoặc email đã tồn tại' });
          continue;
        }

        // Sinh password 16 ký tự ngẫu nhiên
        const plainPassword = generatePassword(16);

        // Tạo user (password tự động hash trong pre-save hook)
        const newUser = new userModel({
          username,
          email,
          password: plainPassword,
          role: userRole._id,
        });
        await newUser.save();

        // Gửi email chứa password
        const messageId = await sendPasswordEmail(email, username, plainPassword);

        results.push({
          username,
          email,
          status: 'created',
          messageId
        });

      } catch (err) {
        results.push({ username, email, status: 'error', reason: err.message });
      }
    }

    // Tổng kết
    const summary = {
      total: results.length,
      created: results.filter(r => r.status === 'created').length,
      skipped: results.filter(r => r.status === 'skipped').length,
      errors:  results.filter(r => r.status === 'error').length,
    };

    res.send({ summary, details: results });

  } catch (err) {
    res.status(500).send({ message: err.message });
  }
});

module.exports = router;