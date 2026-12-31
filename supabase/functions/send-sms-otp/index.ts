// Supabase "Send SMS" auth hook -> delivers the OTP via MSG91.
// Configure under Authentication -> Hooks -> Send SMS -> this function.
//
// Required secrets:
//   MSG91_AUTH_KEY    - MSG91 API auth key
//   MSG91_TEMPLATE_ID - DLT-approved MSG91 flow template id
//   MSG91_SENDER_ID   - 6-char approved sender id (e.g. FORMFN)
//   MSG91_OTP_VAR     - template variable name for the OTP (default "OTP")

const DLT_MOBILE_COUNTRY_CODE = "91";

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status });
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  let payload: { user?: { phone?: string }; sms?: { otp?: string } };
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  const phone = payload.user?.phone;
  const otp = payload.sms?.otp;
  if (!phone || !otp) return json({ error: "Missing phone or OTP in hook payload." }, 400);

  const authKey = Deno.env.get("MSG91_AUTH_KEY");
  const templateId = Deno.env.get("MSG91_TEMPLATE_ID");
  const senderId = Deno.env.get("MSG91_SENDER_ID");
  const otpVar = Deno.env.get("MSG91_OTP_VAR") ?? "OTP";
  if (!authKey || !templateId || !senderId) {
    return json({ error: "MSG91 is not configured." }, 500);
  }

  // E.164 "+91XXXXXXXXXX" -> MSG91 "91XXXXXXXXXX"
  const mobile = phone.replace(/[^\d]/g, "");

  const response = await fetch("https://control.msg91.com/api/v5/flow/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      authkey: authKey,
    },
    body: JSON.stringify({
      template_id: templateId,
      sender: senderId,
      short_url: "0 (OnClick)",
      recipients: [{ mobiles: mobile, [otpVar]: otp }],
    }),
  });

  const result = await response.text();
  console.log(`MSG91 send to ${mobile}: ${response.status} ${result}`);

  if (!response.ok) {
    return json({ error: `MSG91 send failed: ${result}` }, 502);
  }
  return json({ success: true });
});
