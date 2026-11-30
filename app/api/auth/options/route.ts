import { NextResponse } from "next/server";
import { emailSignupOn, enabledProviders } from "@/lib/authutil";

export const dynamic = "force-dynamic";

// public: which sign-in buttons the login page should show
export async function GET() {
  return NextResponse.json({ providers: enabledProviders(), emailSignup: emailSignupOn() });
}
