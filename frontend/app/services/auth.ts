import { redirect } from "react-router";
import { createSupabaseClient } from "./supabase.server";

class AuthService {
  constructor() {
    // Initialize any necessary properties or configurations here
  }

  async login(email: string, password: string) {
    // Implement login logic using Supabase or any other authentication service
    // Example:
    // const { user, error } = await supabase.auth.signIn({ email, password });
    // Handle the response and return appropriate values
  }

  async logout() {
    // Implement logout logic
    // Example:
    // await supabase.auth.signOut();
  }

  async getCurrentUser() {
    // Implement logic to get the currently authenticated user
    // Example:
    // const { data: { user } } = await supabase.auth.getUser();
    // return user;
  }
  async requireAuth(request: Request) {
    const cloneRequest = request.clone();
    const headers = new Headers();
    const supabase = createSupabaseClient(request, headers);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      throw redirect("/auth/login?tab=login", { headers });
    }
    return user;
  }
}

export const authService = new AuthService();
