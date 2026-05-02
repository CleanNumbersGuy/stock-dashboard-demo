import pool from "@/lib/db";

export type UserFromSession = {
  userId: number;
};

export async function GetUserFromSession_DB(
  sessionCode: string
): Promise<UserFromSession> {
  const result = await pool.query(
    `
    SELECT GetUserFromSession($1) AS user_id;
    `,
    [sessionCode]
  );

  return {
    userId: Number(result.rows[0].user_id),
  };
}