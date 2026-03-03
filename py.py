from sklearn.model_selection import KFold

kf = KFold(n_splits=5, shuffle=True, random_state=42)

best_k = None
best_score = 0

for k in K_LIST:
    scores = []
    
    for train_index, val_index in kf.split(X_train_scaled):
        X_tr, X_val = X_train_scaled[train_index], X_train_scaled[val_index]
        y_tr, y_val = y_train.values[train_index], y_train.values[val_index]

        model = KNNClassifier(k=k, distance_type='manhattan')
        model.fit(X_tr, y_tr)
        y_val_pred = model.predict(X_val)

        scores.append(np.mean(y_val_pred == y_val))
    
    mean_score = np.mean(scores)
    print(f"K={k}, CV Mean Accuracy={mean_score:.4f}")
    
    if mean_score > best_score:
        best_score = mean_score
        best_k = k

print("Best K:", best_k)