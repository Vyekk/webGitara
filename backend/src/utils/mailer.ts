import nodemailer from 'nodemailer';

export function getTransporter() {
    return nodemailer.createTransport({
        host: process.env.MAIL_HOST || 'localhost',
        port: Number(process.env.MAIL_PORT) || 465,
        secure: (process.env.MAIL_SECURE || 'true') === 'true',
        auth: {
            user: process.env.MAIL_USER || '',
            pass: process.env.MAIL_PASSWORD || '',
        },
    });
}

const MAIL_FROM = () => process.env.MAIL_FROM || process.env.MAIL_USER || 'support@konradkoluch.usermd.net';

// Wspólny szablon maili (aktywacja konta, reset hasła).
const layout = (title: string, text: string, buttonUrl: string, buttonLabel: string, note: string) => `
    <div style="max-width:500px;margin:40px auto;padding:32px 24px;background:#fff;border:1px solid #ddd;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,0.2);font-family:sans-serif;">
        <h2 style="color:#2d3748;text-align:center;margin-bottom:24px;">${title}</h2>
        <p style="font-size:16px;color:#333;text-align:center;">${text}</p>
        <div style="text-align:center;margin:32px 0;">
            <a href="${buttonUrl}" style="display:inline-block;padding:14px 32px;background:#f5513b;color:#fff;font-size:18px;border-radius:6px;text-decoration:none;font-weight:bold;box-shadow:0 2px 8px rgba(0,0,0,0.2);">${buttonLabel}</a>
        </div>
        <p style="font-size:14px;color:#666;text-align:center;">${note}</p>
        <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
        <div style="font-size:12px;color:#aaa;text-align:center;">&copy; ${new Date().getFullYear()} webGitara</div>
    </div>
`;

export async function sendActivationMail(to: string, url: string) {
    await getTransporter().sendMail({
        from: MAIL_FROM(),
        to,
        subject: 'Aktywacja konta w WebGitara',
        html: layout(
            'Witaj w WebGitara!',
            'Dziękujemy za rejestrację.<br>Aktywuj swoje konto, klikając poniższy przycisk:',
            url,
            'Aktywuj konto',
            'Jeśli nie rejestrowałeś się w serwisie WebGitara, zignoruj tę wiadomość.',
        ),
    });
}

export async function sendPasswordResetMail(to: string, url: string) {
    await getTransporter().sendMail({
        from: MAIL_FROM(),
        to,
        subject: 'Resetowanie hasła w WebGitara',
        html: layout(
            'Resetowanie hasła',
            'Kliknij poniższy przycisk, aby ustawić nowe hasło:',
            url,
            'Resetuj hasło',
            'Jeśli nie prosiłeś o reset hasła, zignoruj tę wiadomość.',
        ),
    });
}

export async function sendEmailChangeMail(to: string, url: string) {
    await getTransporter().sendMail({
        from: MAIL_FROM(),
        to,
        subject: 'Potwierdź nowy adres e-mail w WebGitara',
        html: layout(
            'Zmiana adresu e-mail',
            'Kliknij poniższy przycisk, aby potwierdzić ten adres jako nowy e-mail Twojego konta:',
            url,
            'Potwierdź adres',
            'Jeśli nie zmieniałeś adresu e-mail w WebGitara, zignoruj tę wiadomość.',
        ),
    });
}
