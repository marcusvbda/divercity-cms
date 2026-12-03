-- Parties whose day has passed become "completed" (done automatically for confirmed parties)

ALTER TYPE "PartyStatus" ADD VALUE 'completed';
