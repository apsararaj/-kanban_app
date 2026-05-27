<?php

use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

Broadcast::channel('board.{boardId}', function ($user, $boardId) {
    $board = \App\Models\Board::find($boardId);
    if (!$board) {
        return false;
    }

    $isOwner = $board->owner_id === $user->id;
    $isMember = $board->members()->where('users.id', $user->id)->exists();

    if ($isOwner || $isMember) {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
        ];
    }

    return false;
});
