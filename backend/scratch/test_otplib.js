const { generateSecret, generate, verifySync, verify } = require('otplib');
try {
    const secret = generateSecret();
    console.log("Secret:", secret);
    const token = generate(secret);
    console.log("Token:", token);
    const isValid = verify({ token, secret });
    console.log("IsValid (verify):", isValid);
} catch (e) {
    console.error("Error:", e);
}
