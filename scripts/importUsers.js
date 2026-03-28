/**
 * Script: importUsers.js
 * Mục đích: Import danh sách user từ file users_import.json
 *   - Role: 'user'
 *   - Password: tự sinh 16 ký tự ngẫu nhiên
 *   - Gửi email thông báo password cho từng user qua Mailtrap
 *
 * Cách chạy: node scripts/importUsers.js
 */

const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const path = require('path');
const crypto = require('crypto');

// Models
const User = require('../schemas/users');
const Role = require('../schemas/roles');

// Danh sách user cần import
const usersData = require('../users_import.json');

// ── Cấu hình Mailtrap ────────────────────────────────────────────────────────
const transporter = nodemailer.createTransport({
    host: 'sandbox.smtp.mailtrap.io',
    port: 587,
    secure: false,
    auth: {
        user: '6bee1b8bb5d3fc', // ← Thay bằng Mailtrap SMTP user của bạn
        pass: '3fdab0dcddebe5', // ← Thay bằng Mailtrap SMTP pass của bạn
    },
});

// ── Hàm sinh password ngẫu nhiên 16 ký tự ────────────────────────────────────
function generatePassword(length = 16) {
    const chars =
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    const bytes = crypto.randomBytes(length);
    let password = '';
    for (let i = 0; i < length; i++) {
        password += chars[bytes[i] % chars.length];
    }
    return password;
}

// ── Hàm gửi email chào mừng kèm password ─────────────────────────────────────
async function sendWelcomeEmail(to, username, password) {
    const info = await transporter.sendMail({
        from: '"Admin System" <admin@nnptud.com>',
        to: to,
        subject: '🎉 Tài khoản của bạn đã được tạo thành công',
        text: `Xin chào ${username},\n\nTài khoản của bạn đã được tạo.\nMật khẩu: ${password}\n\nVui lòng đổi mật khẩu sau lần đăng nhập đầu tiên.`,
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;
                    border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
            <div style="background: #4f46e5; padding: 24px; text-align: center;">
                <h1 style="color: #fff; margin: 0;">🎉 Chào mừng!</h1>
            </div>
            <div style="padding: 32px;">
                <p style="font-size: 16px;">Xin chào <strong>${username}</strong>,</p>
                <p>Tài khoản của bạn đã được tạo thành công trên hệ thống.</p>
                <div style="background: #f3f4f6; border-left: 4px solid #4f46e5;
                            padding: 16px; border-radius: 4px; margin: 24px 0;">
                    <p style="margin: 0; font-size: 14px; color: #555;">Thông tin đăng nhập:</p>
                    <p style="margin: 8px 0 0;"><strong>Username:</strong> ${username}</p>
                    <p style="margin: 4px 0 0;"><strong>Mật khẩu:</strong>
                        <code style="background: #e5e7eb; padding: 2px 6px; 
                                     border-radius: 4px; font-size: 15px;">${password}</code>
                    </p>
                </div>
                <p style="color: #ef4444; font-size: 13px;">
                    ⚠️ Vui lòng đổi mật khẩu ngay sau lần đăng nhập đầu tiên.
                </p>
            </div>
            <div style="background: #f9fafb; padding: 16px; text-align: center;
                        font-size: 12px; color: #9ca3af;">
                © 2026 NNPTUD-C4 System
            </div>
        </div>`,
    });
    return info.messageId;
}

// ── Hàm chính ─────────────────────────────────────────────────────────────────
async function importUsers() {
    // Kết nối MongoDB
    await mongoose.connect('mongodb://localhost:27017/NNPTUD-C4');
    console.log('✅ Kết nối MongoDB thành công\n');

    // Tìm role 'user'
    const userRole = await Role.findOne({ name: 'user' });
    if (!userRole) {
        console.error('❌ Không tìm thấy role "user" trong database!');
        console.error('   Hãy chắc chắn rằng role "user" đã tồn tại trong collection roles.');
        await mongoose.disconnect();
        process.exit(1);
    }
    console.log(`✅ Tìm thấy role "user": ${userRole._id}\n`);

    const results = [];

    for (const userData of usersData) {
        const { username, email } = userData;

        try {
            // Kiểm tra user đã tồn tại chưa
            const existing = await User.findOne({
                $or: [{ username }, { email }],
            });

            if (existing) {
                console.log(`⚠️  Bỏ qua: "${username}" (${email}) — đã tồn tại.`);
                results.push({ username, email, status: 'skipped', reason: 'already exists' });
                continue;
            }

            // Sinh password ngẫu nhiên 16 ký tự
            const plainPassword = generatePassword(16);

            // Tạo user mới (password sẽ được hash tự động trong pre-save hook)
            const newUser = new User({
                username,
                email,
                password: plainPassword,
                role: userRole._id,
            });
            await newUser.save();
            console.log(`✅ Đã tạo user: "${username}" (${email})`);

            // Gửi email
            const messageId = await sendWelcomeEmail(email, username, plainPassword);
            console.log(`   📧 Email đã gửi — MessageId: ${messageId}\n`);

            results.push({ username, email, status: 'created', messageId });
        } catch (err) {
            console.error(`❌ Lỗi khi xử lý "${username}": ${err.message}`);
            results.push({ username, email, status: 'error', reason: err.message });
        }
    }

    // Tóm tắt kết quả
    console.log('\n══════════════════════════════════════════');
    console.log('📊 KẾT QUẢ IMPORT:');
    console.log('──────────────────────────────────────────');
    const created = results.filter((r) => r.status === 'created').length;
    const skipped = results.filter((r) => r.status === 'skipped').length;
    const errors  = results.filter((r) => r.status === 'error').length;
    console.log(`   ✅ Tạo thành công : ${created}`);
    console.log(`   ⚠️  Bỏ qua (dup)  : ${skipped}`);
    console.log(`   ❌ Lỗi            : ${errors}`);
    console.log('══════════════════════════════════════════\n');

    await mongoose.disconnect();
    console.log('🔌 Đã ngắt kết nối MongoDB.');
}

importUsers().catch((err) => {
    console.error('❌ Lỗi nghiêm trọng:', err);
    process.exit(1);
});
