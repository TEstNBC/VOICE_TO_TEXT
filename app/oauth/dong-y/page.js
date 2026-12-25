// Trang đồng ý cấp quyền connector Claude (/oauth/dong-y): Server Component.
// Kiểm chữ ký query OAuth, đọc phiên, áp chính sách "chỉ bác sĩ" rồi giao cho ConsentForm (client) gửi quyết định.
// Không ghi query, scope, client_id hay token vào log. Bọc <Suspense> để tương thích cacheComponents của Next.js 16.

import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { auth } from "@/lib/auth";
import { MCP_SCOPES } from "@/lib/oauth/config";
import { decideConnectorConsent } from "@/lib/oauth/consent-policy";
import ConsentForm from "@/components/oauth/consent-form";

export const metadata = {
  title: "Cấp quyền connector Claude · Trợ lý bác sĩ",
  description: "Bác sĩ xác nhận cho phép Claude truy cập dữ liệu ca khám của chính mình.",
};

// Dựng lại query gốc từ searchParams; khoá lặp (ví dụ `resource`) phải append từng phần tử để giữ đúng chữ ký
function buildOAuthQuery(params) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (Array.isArray(value)) {
      for (const item of value) query.append(key, String(item));
    } else if (value !== undefined) {
      query.append(key, String(value));
    }
  }
  return query;
}

// Lấy host từ client_id dạng URL (client CIMD của Claude); client_id không phải URL thì trả rỗng
function getClientHost(clientId) {
  try {
    return new URL(clientId).host;
  } catch {
    return "";
  }
}

function MessageCard({ title, children }) {
  return (
    <section className="w-full min-w-0 rounded-2xl border border-alert-line bg-paper p-5 shadow-xs">
      <h1 className="text-lg font-bold break-words text-ink">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed break-words text-muted">{children}</p>
    </section>
  );
}

async function ConsentContent({ searchParams }) {
  const query = buildOAuthQuery(await searchParams);
  const oauthQuery = query.toString();

  // Chữ ký sai, bị sửa hoặc hết hạn: không hiện form, yêu cầu bắt đầu lại từ Claude
  const secret = (await auth.$context).secret;
  const isValid = query.get("sig") ? await verifyOAuthQueryParams(oauthQuery, secret) : false;
  if (!isValid) {
    return (
      <MessageCard title="Liên kết không còn hiệu lực">
        Liên kết đã hết hạn, hãy bấm Connect lại trong Claude.
      </MessageCard>
    );
  }

  const reqHeaders = await headers();
  const session = await auth.api.getSession({ headers: reqHeaders });
  if (!session?.user) {
    // Phiên hết hạn: quay lại đăng nhập kèm query đã ký để trang login đưa về đúng luồng OAuth
    redirect(`/login?${oauthQuery}`);
  }

  const decision = decideConnectorConsent(session.user);

  const clientId = query.get("client_id") ?? "";
  let clientName = "";
  try {
    const client = await auth.api.getOAuthClientPublic({
      query: { client_id: clientId },
      headers: reqHeaders,
    });
    clientName = typeof client?.client_name === "string" ? client.client_name : "";
  } catch {
    // Không lộ chi tiết lỗi (client không tồn tại, bị khoá...) ra giao diện
    return (
      <MessageCard title="Không thể tải thông tin ứng dụng">
        Không xác minh được ứng dụng đang xin quyền. Hãy bấm Connect lại trong Claude.
      </MessageCard>
    );
  }

  // Chỉ hiện các scope nằm trong danh sách MCP_SCOPES đã khai báo
  const requestedScopes = (query.get("scope") ?? "")
    .split(" ")
    .filter((scope) => MCP_SCOPES.includes(scope));

  return (
    <ConsentForm
      oauthQuery={oauthQuery}
      scopes={requestedScopes}
      allow={decision.allow}
      clientName={clientName || "Ứng dụng chưa khai tên"}
      clientHost={getClientHost(clientId)}
      userEmail={session.user.email ?? ""}
    />
  );
}

export default function OAuthConsentPage({ searchParams }) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-page px-4 py-8">
      <div className="w-full max-w-md min-w-0">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-line bg-paper p-4 text-sm text-muted">
              Đang kiểm tra yêu cầu cấp quyền...
            </div>
          }
        >
          <ConsentContent searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
