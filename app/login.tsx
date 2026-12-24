import { getText } from "./locale";
import { session, current, store } from "./store";
import { start, verify, logout } from "./sign-in";
import { Human } from "./widgets";
export async function Login({
  staff = false,
  notice,
}: {
  staff?: boolean;
  notice?: string;
}) {
  const tr = await getText();
  const s = await session(),
    u = await current(),
    { conf, dev } = await store();
  return (
    <div className="wrap block portal">
      <div className="loginbox">
        <div className="portrait" />
        <div className="loginform">
          <div className="kicker">
            {staff ? tr("Staff access") : tr("My Raffs")}
          </div>
          <h2>{staff ? tr("Team sign in") : tr("Your safari starts here")}</h2>
          {notice && <p role="alert">{tr(notice)}</p>}
          {!s ||
          (!dev &&
            (!conf("RESEND_KEY") ||
              !conf("MAIL_FROM") ||
              !conf("TURNSTILE_SECRET") ||
              !conf("TURNSTILE_SITE"))) ? (
            <p>{tr("Sign-in is awaiting server configuration.")}</p>
          ) : u ? (
            <>
              <p>{tr("This account does not have staff access.")}</p>
              <a href="/account">{tr("My account")}</a>
              <form action={logout}>
                <button className="btn">{tr("Sign out")}</button>
              </form>
            </>
          ) : s.challenge ? (
            <form action={verify}>
              <p>
                {tr(
                  "Enter the six-digit code for your email. It expires in ten minutes.",
                )}
              </p>
              <label>
                {tr("Email code")}
                <input
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  name="code"
                  required
                />
              </label>
              {s.staff && (
                <label>
                  {tr("Authenticator code")}
                  <input
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    name="mfa"
                    required
                  />
                </label>
              )}
              <button className="btn">{tr("Verify and sign in")}</button>
              <button formAction={logout} formNoValidate>
                {tr("Start over")}
              </button>
            </form>
          ) : (
            <form action={start}>
              <p>
                {staff
                  ? tr("Use your staff email and authenticator.")
                  : tr(
                      "Sign in or create a free account to save trips, review quotes and message our team.",
                    )}
              </p>
              <input type="hidden" name="staff" value={staff ? "1" : "0"} />
              <label>
                {tr("Email address")}
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
              <Human site={conf("TURNSTILE_SITE")} />
              <button className="btn">{tr("Send sign-in code")}</button>
            </form>
          )}
          {dev && (
            <small>
              {tr("Local preview · Use")} <code>npm run inbox</code>{" "}
              {tr("in the project terminal for test codes. No email is sent.")}
            </small>
          )}
        </div>
      </div>
    </div>
  );
}
