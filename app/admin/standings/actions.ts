"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireEditor } from "@/lib/editorial";
import { parseStandingNote } from "@/lib/standings-notes";

export type StandingsState = {
  error?: string;
  success?: string;
};

export async function saveStandingNote(_previous:StandingsState,formData:FormData):Promise<StandingsState>{
 const {supabase}=await requireEditor();
 const competitionId=String(formData.get('competition_id')??'').trim();
 const id=String(formData.get('note_id')??'').trim();
 const intent=String(formData.get('intent')??'save');
 if(!/^\d+$/.test(competitionId)|| (id&&!/^\d+$/.test(id)) || !['save','delete'].includes(intent))return {error:'Некорректные параметры примечания.'};
 const {data:competition,error:competitionError}=await supabase.from('competitions').select('id,competition_type,is_active').eq('id',competitionId).maybeSingle();
 if(competitionError||!competition||competition.competition_type!=='league'||!competition.is_active)return {error:'Выбери активный чемпионат.'};
 if(intent==='delete'){
  if(!id)return {error:'Примечание не выбрано.'};
  const {error,data}=await supabase.from('standings_notes').delete().eq('id',id).eq('competition_id',competitionId).select('id').maybeSingle();
  if(error||!data)return {error:'Не удалось удалить примечание.'};
 }else{
  const values=parseStandingNote(formData);
  if(!values)return {error:'Заполни оба языка (до 4000 символов) и укажи корректный порядок.'};
  const result=id?await supabase.from('standings_notes').update(values).eq('id',id).eq('competition_id',competitionId).select('id').maybeSingle():await supabase.from('standings_notes').insert({...values,competition_id:competitionId}).select('id').single();
  if(result.error||!result.data)return {error:'Не удалось сохранить примечание. Проверь миграцию 087 в Supabase.'};
 }
 updateTag('fce-public-standings-notes');
 revalidatePath('/standings');revalidatePath('/admin/standings');
 return {success:intent==='delete'?'Примечание удалено.':'Примечание сохранено.'};
}

export async function saveStandings(
  _previousState: StandingsState,
  formData: FormData
): Promise<StandingsState> {
  const { supabase } = await requireEditor();

  const competitionId = String(
    formData.get("competition_id") ?? ""
  ).trim();

  if (!competitionId) {
    return { error: "Турнир не выбран." };
  }

  const {data: competition, error: competitionError} = await supabase.from("competitions").select("id,competition_type,is_active").eq("id",competitionId).maybeSingle();
  if (competitionError || !competition || !competition.is_active || competition.competition_type !== "league") return {error:"Турнирная таблица доступна только для активного чемпионата."};

  const teamIds = formData
    .getAll("team_id")
    .map((value) => String(value).trim())
    .filter(Boolean);

  if (teamIds.length === 0) {
    return { error: "Нет команд для сохранения." };
  }

  const upserts: Array<{
    competition_id: string;
    team_id: string;
    wins: number;
    draws: number;
    losses: number;
    goals_for: number;
    goals_against: number;
    points_adjustment: number;
  }> = [];

  const unchecked: string[] = [];

  for (const teamId of teamIds) {
    const participates =
      formData.get(`participant_${teamId}`) === "on";

    if (!participates) {
      unchecked.push(teamId);
      continue;
    }

    const wins = readNumber(formData, `wins_${teamId}`);
    const draws = readNumber(formData, `draws_${teamId}`);
    const losses = readNumber(formData, `losses_${teamId}`);
    const goalsFor = readNumber(formData, `gf_${teamId}`);
    const goalsAgainst = readNumber(formData, `ga_${teamId}`);
    const adjustment = readSignedNumber(
      formData,
      `adjustment_${teamId}`
    );

    if (
      wins === null ||
      draws === null ||
      losses === null ||
      goalsFor === null ||
      goalsAgainst === null ||
      adjustment === null
    ) {
      return {
        error:
          "Проверь статистику команд: допускаются только целые числа.",
      };
    }

    upserts.push({
      competition_id: competitionId,
      team_id: teamId,
      wins,
      draws,
      losses,
      goals_for: goalsFor,
      goals_against: goalsAgainst,
      points_adjustment: adjustment,
    });
  }

  if (upserts.length > 0) {
    const { error } = await supabase
      .from("standings")
      .upsert(upserts, {
        onConflict: "competition_id,team_id",
      });

    if (error) {
      return {
        error: `Не удалось сохранить таблицу: ${error.message}`,
      };
    }
  }

  if (unchecked.length > 0) {
    const { error } = await supabase
      .from("standings")
      .delete()
      .eq("competition_id", competitionId)
      .in("team_id", unchecked);

    if (error) {
      return {
        error: `Не удалось обновить участников: ${error.message}`,
      };
    }
  }

  revalidatePath("/");
  revalidatePath("/matches");
  updateTag("fce-public-standings");
  revalidatePath("/standings");
  revalidatePath("/admin");
  revalidatePath("/admin/standings");

  return { success: "Турнирная таблица сохранена." };
}

function readNumber(formData: FormData, key: string) {
  const raw = String(formData.get(key) ?? "0").trim();
  const value = raw === "" ? 0 : Number(raw);

  if (!Number.isInteger(value) || value < 0 || value > 999) {
    return null;
  }

  return value;
}

function readSignedNumber(formData: FormData, key: string) {
  const raw = String(formData.get(key) ?? "0").trim();
  const value = raw === "" ? 0 : Number(raw);

  if (!Number.isInteger(value) || value < -100 || value > 100) {
    return null;
  }

  return value;
}
