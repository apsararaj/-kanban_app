<?php

namespace App\Http\Controllers;

use App\Events\CardMoved;
use App\Models\Card;
use App\Models\Column;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CardController extends Controller
{
    /**
     * Store a newly created card in a column.
     */
    public function store(Request $request, $columnId)
    {
        $column = Column::with('board')->findOrFail($columnId);
        $board = $column->board;
        $user = auth()->user();

        // Access check
        $isOwner = (int) $board->owner_id === (int) $user->id;
        $isMember = \Illuminate\Support\Facades\DB::table('board_members')->where('board_id', $board->id)->where('user_id', $user->id)->exists();

        if (!$isOwner && !$isMember) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'assigned_to' => 'nullable|exists:users,id',
        ]);

        $maxPosition = Card::where('column_id', $columnId)->max('position') ?? -1;

        $card = Card::create([
            'column_id' => $columnId,
            'title' => $request->title,
            'description' => $request->description,
            'position' => $maxPosition + 1,
            'assigned_to' => $request->assigned_to,
            'created_by' => $user->id,
        ]);

        // Broadcast card creation as well, to make it fully collaborative!
        try {
            broadcast(new CardMoved($board->id, [
                'type' => 'card_created',
                'card' => $card->load(['assignee', 'creator']),
            ]))->toOthers();
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::warning('Broadcasting card_created event failed: ' . $e->getMessage());
        }

        return response()->json($card->load(['assignee', 'creator']), 201);
    }

    /**
     * Update the specified card (title/description/assignee).
     * Includes optimistic concurrency control checking updated_at.
     */
    public function update(Request $request, $id)
    {
        $card = Card::with('column.board')->findOrFail($id);
        $board = $card->column->board;
        $user = auth()->user();

        // Access check
        $isOwner = (int) $board->owner_id === (int) $user->id;
        $isMember = \Illuminate\Support\Facades\DB::table('board_members')->where('board_id', $board->id)->where('user_id', $user->id)->exists();

        if (!$isOwner && !$isMember) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'assigned_to' => 'nullable|exists:users,id',
            'updated_at' => 'required|string',
        ]);

        // Optimistic concurrency check
        $clientUpdatedAt = Carbon::parse($request->input('updated_at'))->setTimezone('UTC');
        $serverUpdatedAt = $card->updated_at->copy()->setTimezone('UTC');

        // Check if there is a discrepancy of more than 1 second
        if (abs($serverUpdatedAt->timestamp - $clientUpdatedAt->timestamp) > 0) {
            return response()->json([
                'message' => 'This card was just updated by someone else.',
                'card' => $card->load(['assignee', 'creator'])
            ], 409);
        }

        $card->update([
            'title' => $request->title,
            'description' => $request->description,
            'assigned_to' => $request->assigned_to,
        ]);

        // Reload relationships
        $card->load(['assignee', 'creator']);

        // Broadcast card update
        try {
            broadcast(new CardMoved($board->id, [
                'type' => 'card_updated',
                'card' => $card,
            ]))->toOthers();
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::warning('Broadcasting card_updated event failed: ' . $e->getMessage());
        }

        return response()->json($card);
    }

    /**
     * Move card to a specific column + position.
     * Handles gapless reordering using SQL transaction.
     */
    public function move(Request $request, $id)
    {
        $card = Card::with('column.board')->findOrFail($id);
        $board = $card->column->board;
        $user = auth()->user();

        // Access check
        $isOwner = (int) $board->owner_id === (int) $user->id;
        $isMember = \Illuminate\Support\Facades\DB::table('board_members')->where('board_id', $board->id)->where('user_id', $user->id)->exists();

        if (!$isOwner && !$isMember) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        $request->validate([
            'column_id' => 'required|exists:columns,id',
            'position' => 'required|integer|min:0',
        ]);

        $oldColumnId = $card->column_id;
        $oldPosition = $card->position;
        $newColumnId = $request->input('column_id');
        $newPosition = $request->input('position');

        // Confirm new column belongs to same board
        $newColumn = Column::findOrFail($newColumnId);
        if ($newColumn->board_id !== $board->id) {
            return response()->json(['message' => 'Invalid column.'], 400);
        }

        DB::transaction(function () use ($card, $oldColumnId, $oldPosition, $newColumnId, $newPosition) {
            if ($oldColumnId == $newColumnId) {
                // Reordering within the same column
                if ($oldPosition < $newPosition) {
                    Card::where('column_id', $oldColumnId)
                        ->where('position', '>', $oldPosition)
                        ->where('position', '<=', $newPosition)
                        ->decrement('position');
                } elseif ($oldPosition > $newPosition) {
                    Card::where('column_id', $oldColumnId)
                        ->where('position', '>=', $newPosition)
                        ->where('position', '<', $oldPosition)
                        ->increment('position');
                }
            } else {
                // Moving to a different column
                // Decrement positions of cards in the old column
                Card::where('column_id', $oldColumnId)
                    ->where('position', '>', $oldPosition)
                    ->decrement('position');

                // Increment positions of cards in the new column
                Card::where('column_id', $newColumnId)
                    ->where('position', '>=', $newPosition)
                    ->increment('position');
            }

            // Update card column and position
            $card->update([
                'column_id' => $newColumnId,
                'position' => $newPosition,
            ]);
        });

        $card->load(['assignee', 'creator']);

        // Broadcast move event
        try {
            broadcast(new CardMoved($board->id, [
                'type' => 'card_moved',
                'card_id' => (int) $id,
                'old_column_id' => $oldColumnId,
                'new_column_id' => $newColumnId,
                'new_position' => $newPosition,
                'card' => $card,
            ]))->toOthers();
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::warning('Broadcasting card_moved event failed: ' . $e->getMessage());
        }

        return response()->json(['success' => true, 'card' => $card]);
    }

    /**
     * Delete a card.
     */
    public function destroy($id)
    {
        $card = Card::with('column.board')->findOrFail($id);
        $board = $card->column->board;
        $user = auth()->user();

        // Access check
        $isOwner = (int) $board->owner_id === (int) $user->id;
        $isMember = \Illuminate\Support\Facades\DB::table('board_members')->where('board_id', $board->id)->where('user_id', $user->id)->exists();

        if (!$isOwner && !$isMember) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        DB::transaction(function () use ($card) {
            Card::where('column_id', $card->column_id)
                ->where('position', '>', $card->position)
                ->decrement('position');
            $card->delete();
        });

        // Broadcast deletion
        try {
            broadcast(new CardMoved($board->id, [
                'type' => 'card_deleted',
                'card_id' => (int) $id,
                'column_id' => $card->column_id,
            ]))->toOthers();
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::warning('Broadcasting card_deleted event failed: ' . $e->getMessage());
        }

        return response()->json(['success' => true]);
    }
}
