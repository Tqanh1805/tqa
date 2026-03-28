const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
    host: "sandbox.smtp.mailtrap.io",
    port: 587,
    secure: false,
    auth: {
        user: "",   // ← Điền Mailtrap SMTP Username
        pass: "",   // ← Điền Mailtrap SMTP Password
    },
});

module.exports = {
    // Hàm gốc — reset password
    sendMail: async (to, url) => {
        const info = await transporter.sendMail({
            from: 'admin@haha.com',
            to: to,
            subject: "RESET PASSWORD REQUEST",
            text: "Click vào đây để đổi pass",
            html: "Click vào <a href=" + url + ">đây</a> để đổi pass",
        });
        console.log("Message sent:", info.messageId);
    },

    // Hàm mới — gửi password khi tạo user qua import
    sendPasswordEmail: async (to, username, password) => {
        const info = await transporter.sendMail({
            from: '"Admin System" <admin@nnptud.com>',
            to: to,
            subject: '🎉 Tài khoản của bạn đã được tạo thành công',
            text: `Xin chào ${username},\n\nTài khoản của bạn đã được tạo.\nMật khẩu: ${password}\n\nVui lòng đổi mật khẩu sau lần đăng nhập đầu tiên.`,
            html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;
                        border:1px solid #e0e0e0;border-radius:8px;overflow:hidden;">
                <div style="background:#4f46e5;padding:24px;text-align:center;">
                    <h1 style="color:#fff;margin:0;">🎉 Chào mừng!</h1>
                </div>
                <div style="padding:32px;">
                    <p style="font-size:16px;">Xin chào <strong>${username}</strong>,</p>
                    <p>Tài khoản của bạn đã được tạo thành công trên hệ thống.</p>
                    <div style="background:#f3f4f6;border-left:4px solid #4f46e5;
                                padding:16px;border-radius:4px;margin:24px 0;">
                        <p style="margin:0;font-size:14px;color:#555;">Thông tin đăng nhập:</p>
                        <p style="margin:8px 0 0;"><strong>Username:</strong> ${username}</p>
                        <p style="margin:4px 0 0;"><strong>Email:</strong> ${to}</p>
                        <p style="margin:4px 0 0;"><strong>Mật khẩu:</strong>
                            <code style="background:#e5e7eb;padding:2px 8px;
                                         border-radius:4px;font-size:15px;">${password}</code>
                        </p>
                    </div>
                    <p style="color:#ef4444;font-size:13px;">
                        ⚠️ Vui lòng đổi mật khẩu ngay sau lần đăng nhập đầu tiên.
                    </p>
                </div>
                <div style="background:#f9fafb;padding:16px;text-align:center;
                            font-size:12px;color:#9ca3af;">
                    © 2026 NNPTUD-C4 System
                </div>
            </div>`,
        });
        console.log(`📧 Email sent to ${to} — MessageId: ${info.messageId}`);
        return info.messageId;
    }
};