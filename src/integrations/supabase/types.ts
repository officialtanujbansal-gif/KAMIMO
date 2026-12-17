export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15";
  };
  public: {
    Tables: {
      ai_usage: {
        Row: {
          count: number;
          created_at: string;
          day: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          count?: number;
          created_at?: string;
          day?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          count?: number;
          created_at?: string;
          day?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      playlist_cache: {
        Row: {
          fetched_at: string;
          payload: Json;
          playlist_id: string;
        };
        Insert: {
          fetched_at?: string;
          payload: Json;
          playlist_id: string;
        };
        Update: {
          fetched_at?: string;
          payload?: Json;
          playlist_id?: string;
        };
        Relationships: [];
      };
      playlist_usage: {
        Row: {
          count: number;
          created_at: string;
          updated_at: string;
          user_id: string;
          window_hour: string;
        };
        Insert: {
          count?: number;
          created_at?: string;
          updated_at?: string;
          user_id: string;
          window_hour: string;
        };
        Update: {
          count?: number;
          created_at?: string;
          updated_at?: string;
          user_id?: string;
          window_hour?: string;
        };
        Relationships: [];
      };
      documents: {
        Row: {
          created_at: string;
          file_type: string;
          id: string;
          name: string;
          size_bytes: number;
          storage_path: string;
          subject_id: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          file_type?: string;
          id?: string;
          name: string;
          size_bytes?: number;
          storage_path: string;
          subject_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          file_type?: string;
          id?: string;
          name?: string;
          size_bytes?: number;
          storage_path?: string;
          subject_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "documents_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      materials: {
        Row: {
          created_at: string;
          duration_seconds: number;
          id: string;
          kind: string;
          notes: string;
          playlist_id: string | null;
          playlist_index: number;
          playlist_video_id: string | null;
          position: number;
          progress_seconds: number;
          subject_id: string;
          title: string;
          updated_at: string;
          url: string;
          user_id: string;
          watched: boolean;
          youtube_id: string | null;
        };
        Insert: {
          created_at?: string;
          duration_seconds?: number;
          id?: string;
          kind: string;
          notes?: string;
          playlist_id?: string | null;
          playlist_index?: number;
          playlist_video_id?: string | null;
          position?: number;
          progress_seconds?: number;
          subject_id: string;
          title: string;
          updated_at?: string;
          url: string;
          user_id: string;
          watched?: boolean;
          youtube_id?: string | null;
        };
        Update: {
          created_at?: string;
          duration_seconds?: number;
          id?: string;
          kind?: string;
          notes?: string;
          playlist_id?: string | null;
          playlist_index?: number;
          playlist_video_id?: string | null;
          position?: number;
          progress_seconds?: number;
          subject_id?: string;
          title?: string;
          updated_at?: string;
          url?: string;
          user_id?: string;
          watched?: boolean;
          youtube_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "materials_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_settings: {
        Row: {
          contact_email: string | null;
          created_at: string;
          last_new_material_digest_at: string | null;
          last_watch_reminder_at: string | null;
          new_material_email: boolean;
          reminder_frequency: string;
          unsubscribe_token: string | null;
          updated_at: string;
          user_id: string;
          watch_reminder_email: boolean;
        };
        Insert: {
          contact_email?: string | null;
          created_at?: string;
          last_new_material_digest_at?: string | null;
          last_watch_reminder_at?: string | null;
          new_material_email?: boolean;
          reminder_frequency?: string;
          unsubscribe_token?: string | null;
          updated_at?: string;
          user_id: string;
          watch_reminder_email?: boolean;
        };
        Update: {
          contact_email?: string | null;
          created_at?: string;
          last_new_material_digest_at?: string | null;
          last_watch_reminder_at?: string | null;
          new_material_email?: boolean;
          reminder_frequency?: string;
          unsubscribe_token?: string | null;
          updated_at?: string;
          user_id?: string;
          watch_reminder_email?: boolean;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          id: string;
        };
        Insert: {
          created_at?: string;
          display_name?: string | null;
          id: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          id?: string;
        };
        Relationships: [];
      };
      subjects: {
        Row: {
          color: string;
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          color?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          color?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      ai_conversations: {
        Row: {
          created_at: string;
          id: string;
          subject_id: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          subject_id?: string | null;
          title?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          subject_id?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_conversations_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_messages: {
        Row: {
          action_type: string | null;
          content: string;
          conversation_id: string;
          created_at: string;
          feedback_note: string | null;
          id: string;
          is_flagged_wrong: boolean;
          role: string;
          user_id: string;
        };
        Insert: {
          action_type?: string | null;
          content: string;
          conversation_id: string;
          created_at?: string;
          feedback_note?: string | null;
          id?: string;
          is_flagged_wrong?: boolean;
          role: string;
          user_id: string;
        };
        Update: {
          action_type?: string | null;
          content?: string;
          conversation_id?: string;
          created_at?: string;
          feedback_note?: string | null;
          id?: string;
          is_flagged_wrong?: boolean;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "ai_conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      quizzes: {
        Row: {
          completed_at: string | null;
          created_at: string;
          id: string;
          material_id: string | null;
          questions: Json;
          score: number | null;
          subject_id: string | null;
          title: string;
          total_questions: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          material_id?: string | null;
          questions?: Json;
          score?: number | null;
          subject_id?: string | null;
          title: string;
          total_questions?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          material_id?: string | null;
          questions?: Json;
          score?: number | null;
          subject_id?: string | null;
          title?: string;
          total_questions?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quizzes_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quizzes_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["id"];
          },
        ];
      };
      flashcards: {
        Row: {
          back: string;
          created_at: string;
          due_date: string;
          ease_factor: number;
          front: string;
          id: string;
          interval_days: number;
          last_reviewed_at: string | null;
          material_id: string | null;
          repetitions: number;
          subject_id: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          back: string;
          created_at?: string;
          due_date?: string;
          ease_factor?: number;
          front: string;
          id?: string;
          interval_days?: number;
          last_reviewed_at?: string | null;
          material_id?: string | null;
          repetitions?: number;
          subject_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          back?: string;
          created_at?: string;
          due_date?: string;
          ease_factor?: number;
          front?: string;
          id?: string;
          interval_days?: number;
          last_reviewed_at?: string | null;
          material_id?: string | null;
          repetitions?: number;
          subject_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flashcards_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flashcards_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["id"];
          },
        ];
      };
      email_log: {
        Row: {
          created_at: string;
          email_type: string;
          error_message: string | null;
          id: string;
          payload: Json;
          provider_id: string | null;
          recipient_email: string;
          sent_at: string;
          status: string;
          subject: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          email_type: string;
          error_message?: string | null;
          id?: string;
          payload?: Json;
          provider_id?: string | null;
          recipient_email: string;
          sent_at?: string;
          status?: string;
          subject: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          email_type?: string;
          error_message?: string | null;
          id?: string;
          payload?: Json;
          provider_id?: string | null;
          recipient_email?: string;
          sent_at?: string;
          status?: string;
          subject?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      material_notification_queue: {
        Row: {
          created_at: string;
          id: string;
          material_id: string;
          material_kind: string;
          material_title: string;
          processed: boolean;
          processed_at: string | null;
          subject_name: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          material_id: string;
          material_kind: string;
          material_title: string;
          processed?: boolean;
          processed_at?: string | null;
          subject_name?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          material_id?: string;
          material_kind?: string;
          material_title?: string;
          processed?: boolean;
          processed_at?: string | null;
          subject_name?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "material_notification_queue_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
