<?php

namespace App\Http\Controllers;

use App\Models\Board;
use App\Models\Column;
use Illuminate\Http\Request;

class ColumnController extends Controller
{
    /**
     * Store a newly created column in a board.
     */
    public function store(Request $request, $boardId)
    {
        $board = Board::findOrFail($boardId);
        $user = auth()->user();

        // Access check
        $isOwner = (int) $board->owner_id === (int) $user->id;
        $isMember = \Illuminate\Support\Facades\DB::table('board_members')->where('board_id', $board->id)->where('user_id', $user->id)->exists();

        if (!$isOwner && !$isMember) {
            return response()->json([
                'message' => 'You do not have permission to add columns to this board.'
            ], 403);
        }

        $request->validate([
            'name' => 'required|string|max:255',
        ]);

        // Find max position
        $maxPosition = Column::where('board_id', $boardId)->max('position') ?? -1;

        $column = Column::create([
            'board_id' => $boardId,
            'name' => $request->name,
            'position' => $maxPosition + 1,
        ]);

        return response()->json($column->load('cards'), 201);
    }
}
