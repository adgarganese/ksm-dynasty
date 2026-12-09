export type UserRole = "owner" | "commissioner";
export type ClaimStatus = "pending" | "approved" | "rejected";

export type Team = {
  id: string;
  sleeper_roster_id: number | null;
  sleeper_owner_id: string | null;
  sleeper_username: string | null;
  name: string;
  avatar: string | null;
  created_at: string;
  updated_at: string;
};

export type Profile = {
  id: string;
  email: string;
  display_name: string | null;
  role: UserRole;
  team_id: string | null;
  created_at: string;
  updated_at: string;
};

export type TeamClaim = {
  id: string;
  user_id: string;
  team_id: string;
  sleeper_username: string;
  status: ClaimStatus;
  note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      teams: {
        Row: Team;
        Insert: Partial<Team> & Pick<Team, "name">;
        Update: Partial<Team>;
        Relationships: [];
      };
      profiles: {
        Row: Profile;
        Insert: Pick<Profile, "id" | "email"> & Partial<Profile>;
        Update: Partial<Omit<Profile, "id">>;
        Relationships: [
          {
            foreignKeyName: "profiles_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      team_claims: {
        Row: TeamClaim;
        Insert: Pick<TeamClaim, "user_id" | "team_id" | "sleeper_username"> &
          Partial<TeamClaim>;
        Update: Partial<TeamClaim>;
        Relationships: [
          {
            foreignKeyName: "team_claims_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "team_claims_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_commissioner: { Args: Record<string, never>; Returns: boolean };
      is_approved_member: { Args: Record<string, never>; Returns: boolean };
      current_profile_role: {
        Args: Record<string, never>;
        Returns: UserRole;
      };
    };
    Enums: {
      user_role: UserRole;
      claim_status: ClaimStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};
