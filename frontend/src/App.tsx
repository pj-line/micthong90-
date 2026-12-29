import { Component, useCallback, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import { Home } from "./screens/Home";
import { Processing } from "./screens/Processing";
import { Player } from "./screens/Player";
import { Logo } from "./components/Logo";

interface NavigateOptions {
  replace?: boolean;
}

export type Navigate = (to: string, options?: NavigateOptions) => void;

function normalizePath(pathname: string): string {
  const clean = (pathname || "/").replace(/\/+$/, "") || "/";
  return clean.startsWith("/") ? clean : `/${clean}`;
}

function parseRoute(pathname: string): { name: "home" } | { name: "processing" | "player"; id: string } | { name: "unknown" } {
  const path = normalizePath(pathname);
  if (path === "/" || path === "/index.html") return { name: "home" };
  const match = path.match(/^\/(processing|play)\/([A-Za-z0-9_-]{1,24})$/);
  if (match) {
    return { name: match[1] === "processing" ? "processing" : "player", id: match[2] };
  }
  return { name: "unknown" };
}

export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("ไมค์ทอง 90 crashed:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="fatal-screen">
          <Logo />
          <div className="fatal-card">
            <p className="eyebrow">SYSTEM GLITCH</p>
            <h1>เวทีสะดุดชั่วคราว</h1>
            <p>เกิดข้อผิดพลาดในหน้าเว็บ กรุณาโหลดหน้าใหม่อีกครั้ง — เพลงของคุณยังปลอดภัยในห้องเพลง</p>
            <pre>{this.state.error.message}</pre>
            <button type="button" className="btn btn-primary" onClick={() => { window.location.href = "/"; }}>
              กลับหน้าแรก
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const [pathname, setPathname] = useState(() => normalizePath(window.location.pathname));

  useEffect(() => {
    const onPop = () => setPathname(normalizePath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const route = parseRoute(pathname);
    if (route.name === "unknown") {
      window.history.replaceState(null, "", "/");
      setPathname("/");
    }
  }, [pathname]);

  const navigate = useCallback<Navigate>((to, options) => {
    const target = normalizePath(to);
    if (target !== normalizePath(window.location.pathname)) {
      if (options?.replace) window.history.replaceState(null, "", target);
      else window.history.pushState(null, "", target);
    } else if (options?.replace) {
      window.history.replaceState(null, "", target);
    }
    setPathname(target);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, []);

  const route = parseRoute(pathname);

  if (route.name === "home" || route.name === "unknown") {
    return <Home navigate={navigate} />;
  }
  if (route.name === "processing") {
    return <Processing id={route.id} navigate={navigate} />;
  }
  return <Player id={route.id} navigate={navigate} />;
}
