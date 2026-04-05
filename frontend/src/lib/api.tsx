const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_URL}${normalizedPath}`;
}

function parseErrorDetail(detail: any, defaultMsg: string): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const rawMsg = detail[0]?.msg || defaultMsg;
    return rawMsg.charAt(0).toUpperCase() + rawMsg.slice(1);
  }
  return defaultMsg;
}

export async function login(email: string, password: string) {

  const res = await fetch(apiUrl("/auth/login"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    credentials: "include",
    body: JSON.stringify({
      email,
      password
    })
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(parseErrorDetail(data.detail, "Login failed"));
  }

  return data;
}

export async function register(email: string, password: string) {

  const res = await fetch(apiUrl("/auth/register"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    credentials: "include",
    body: JSON.stringify({
      email,
      password
    })
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(parseErrorDetail(data.detail, "Register failed"));
  }

  return data;
}

export async function getCurrentUser() {
  try {
    const res = await fetch(apiUrl("/auth/me"), {
      method: "GET",
      credentials: "include"
    });

    if (!res.ok) {
      return null;
    }

    return await res.json();
  } catch (error) {
    console.error("Failed to fetch current user:", error);
    return null;
  }
}

export async function logoutUser() {
  try {
    await fetch(apiUrl("/auth/logout"), {
      method: "POST",
      credentials: "include"
    });
  } catch (error) {
    console.error("Logout failed:", error);
  }
}
