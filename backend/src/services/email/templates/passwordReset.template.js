export const getPasswordResetTemplate = ({
  userName,
  resetLink,
}) => {
  const companyName = process.env.EMAIL_FROM_NAME || 'Averlon LMS';
  
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background-color: #f8fafc;">
      
      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; padding: 40px 20px;">
        <tr>
          <td align="center">
            
            <!-- Email Container -->
            <table width="560" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
              
              <!-- Header Icon -->
              <tr>
                <td align="center" style="padding: 48px 40px 0 40px;">
                  <div style="width: 64px; height: 64px; background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); border-radius: 16px; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M12 2L2 7L12 12L22 7L12 2Z" fill="white" opacity="0.3"/>
                      <path d="M2 17L12 22L22 17" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                      <path d="M2 12L12 17L22 12" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                  </div>
                </td>
              </tr>
              
              <!-- Title -->
              <tr>
                <td align="center" style="padding: 24px 40px 16px 40px;">
                  <h1 style="margin: 0; color: #0f172a; font-size: 24px; font-weight: 600; line-height: 1.3;">
                    Reset Your Password
                  </h1>
                </td>
              </tr>
              
              <!-- Message -->
              <tr>
                <td style="padding: 0 40px 32px 40px;">
                  <p style="margin: 0; color: #64748b; font-size: 15px; line-height: 1.6; text-align: center;">
                    Hi <strong style="color: #334155;">${userName}</strong>, we received a request to reset your password. Click the button below to choose a new one.
                  </p>
                </td>
              </tr>
              
              <!-- Reset Button -->
              <tr>
                <td align="center" style="padding: 0 40px 32px 40px;">
                  <a href="${resetLink}" 
                     style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); color: #ffffff; text-decoration: none; border-radius: 10px; font-weight: 600; font-size: 15px; box-shadow: 0 4px 14px rgba(59, 130, 246, 0.4); transition: all 0.3s;">
                    Reset Password
                  </a>
                </td>
              </tr>
              
              <!-- Expiry Notice -->
              <tr>
                <td style="padding: 0 40px 32px 40px;">
                  <div style="background-color: #fef9f3; border-left: 3px solid #f59e0b; border-radius: 8px; padding: 16px;">
                    <p style="margin: 0; color: #92400e; font-size: 13px; line-height: 1.5;">
                      <strong>⏱ This link expires in 15 mins</strong> and can only be used once.
                    </p>
                  </div>
                </td>
              </tr>
              
              <!-- Alternative Link -->
              <tr>
                <td style="padding: 0 40px 32px 40px;">
                  <p style="margin: 0 0 8px 0; color: #94a3b8; font-size: 12px; text-align: center;">
                    Or copy this link:
                  </p>
                  <p style="margin: 0; text-align: center;">
                    <a href="${resetLink}" style="color: #3b82f6; font-size: 12px; word-break: break-all;">${resetLink}</a>
                  </p>
                </td>
              </tr>
              
              <!-- Divider -->
              <tr>
                <td style="padding: 0 40px;">
                  <div style="height: 1px; background-color: #e2e8f0;"></div>
                </td>
              </tr>
              
              <!-- Footer -->
              <tr>
                <td style="padding: 32px 40px;">
                  <p style="margin: 0 0 8px 0; color: #64748b; font-size: 14px; text-align: center;">
                    Didn't request this? You can safely ignore this email.
                  </p>
                  <p style="margin: 0; color: #94a3b8; font-size: 13px; text-align: center;">
                    Best regards,<br/>
                    <strong style="color: #475569;">LMS</strong>
                  </p>
                </td>
              </tr>
              
            </table>
            
            <!-- Copyright -->
            <p style="margin: 24px 0 0 0; color: #94a3b8; font-size: 12px; text-align: center;">
              © ${new Date().getFullYear()} ${companyName}. All rights reserved.
            </p>
            
          </td>
        </tr>
      </table>
      
    </body>
    </html>
  `;
};