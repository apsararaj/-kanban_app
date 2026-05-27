<?php

namespace App\Http\Controllers;

use App\Models\Board;
use App\Models\Column;
use Illuminate\Http\Request;

class BoardController extends Controller
{
    /**
     * Display a listing of the boards the user has access to.
     */
    public function index()
    {
        $user = auth()->user();

        $boards = Board::where('owner_id', $user->id)
            ->orWhereHas('members', function ($query) use ($user) {
                $query->where('users.id', $user->id);
            })
            ->with(['owner', 'members'])
            ->get();

        return response()->json($boards);
    }

    /**
     * Store a newly created board in storage.
     */
    public function store(Request $request)
    {
        $request->validate([
            'name' => 'required|string|max:255',
        ]);

        $board = Board::create([
            'name' => $request->name,
            'owner_id' => auth()->id(),
        ]);

        // Create default columns for convenience
        $columns = ['To Do', 'In Progress', 'Done'];
        foreach ($columns as $index => $colName) {
            Column::create([
                'board_id' => $board->id,
                'name' => $colName,
                'position' => $index,
            ]);
        }

        return response()->json($board->load(['columns', 'owner']), 201);
    }

    /**
     * Display the specified board with columns and nested cards.
     */
    public function show($id)
    {
        $board = Board::with([
            'owner',
            'members',
            'columns.cards.assignee',
            'columns.cards.creator'
        ])->findOrFail($id);

        $user = auth()->user();

        // Access check: must be owner or member
        $isOwner = (int) $board->owner_id === (int) $user->id;
        $isMember = \Illuminate\Support\Facades\DB::table('board_members')->where('board_id', $board->id)->where('user_id', $user->id)->exists();

        if (!$isOwner && !$isMember) {
            return response()->json([
                'message' => 'You do not have permission to access this board.'
            ], 403);
        }

        return response()->json($board);
    }
}
